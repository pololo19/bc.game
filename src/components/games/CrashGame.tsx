'use client'

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type RefObject,
} from 'react'
import {
  CrashChart,
  type CrashCashoutLabel,
  type CrashOwnCashout,
  type CrashTrenballCashout,
} from './crash/CrashChart'
import { CrashControls, type CrashBetRequest } from './crash/CrashControls'
import { CrashHistory } from './crash/CrashHistory'
import { CrashPlayers } from './crash/CrashPlayers'
import { CRASH_MODES, type CrashMode } from './crash/mode'
import { TrenballPanel, type TrenballBetRequest } from './crash/TrenballPanel'
import { Tabs } from '@/components/ui/Tabs'
import { rawMultiplierAt, timeToMultiplier } from '@/lib/games/crash'
import {
  TRENBALL_GREEN_AT,
  TRENBALL_MOON_AT,
  isTrenballPick,
  trenballDisplayMultiplier,
  trenballWins,
  type TrenballPick,
} from '@/lib/games/trenball'
import { holdWager, useSession } from '@/store/session'
import { cn } from '@/lib/utils'

/*
 * Crash — the whole board.
 *
 * This component owns exactly three things: the SSE connection, the money calls,
 * and the round-to-round bookkeeping the panels below it need (queued bet,
 * settled outcome, clock skew). Every pixel is drawn by ./crash/*, and every
 * number that decides anything comes off the stream — nothing here re-derives a
 * crash point, a payout or a winner.
 */

type Phase = 'betting' | 'running' | 'crashed'
/**
 * How a CLASSIC bet is placed — by hand or by the autobet machine. Which market
 * you are betting on is a separate axis, `CrashMode`, and it is switched from
 * above the bet list rather than from this bar, exactly as BC.Game has it.
 */
type BetTab = 'manual' | 'auto'

interface CrashPlayer {
  username: string
  currency: string
  wager: string
  autoCashout: number | null
  cashedOutAt: number | null
  payout: string
  /** Set once the payout credit has committed. See crash-engine CrashPlayer. */
  balanceReady?: boolean
}

interface CrashTrenballBet {
  username: string
  currency: string
  wager: string
  pick: string
  payout: string
  won: boolean
  /** Set once the payout credit has committed, including mid-round green/moon hits. */
  paid?: boolean
}

interface CrashTrenballTotal {
  count: number
  staked: string
}

/** Mirrors `CrashState` in lib/crash-engine — the SSE payload, verbatim. */
interface CrashState {
  roundId: string
  roundIndex: number
  phase: Phase
  hash: string
  multiplier: number
  crashPoint: number | null
  serverSeed: string | null
  phaseEndsAt: number
  players: CrashPlayer[]
  trenball: CrashTrenballBet[]
  trenballTotals: Record<string, CrashTrenballTotal>
  history: { roundIndex: number; crashPoint: number; hash?: string }[]
  /** Server clock when the snapshot was built — see the skew note below. */
  now: number
}

interface Outcome {
  roundId: string
  payout: string
  won: boolean
  multiplier: number
}

const BET_TABS: { value: BetTab; label: string }[] = [
  { value: 'manual', label: 'Manual' },
  { value: 'auto', label: 'Auto' },
]

/**
 * Set on pointer-down of a link, before the click starts a route transition.
 * The curve and the countdown otherwise setState every frame, and Next's
 * navigation is a transition those updates restart — the click closes the
 * menu and the old page stays up until the round stops painting.
 */
let holdPaint = false
if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const target = event.target
      if (!(target instanceof Element) || !target.closest('a[href]')) return
      holdPaint = true
      window.setTimeout(() => {
        if (window.location.pathname.startsWith('/game/crash')) holdPaint = false
      }, 800)
    },
    true,
  )
}

/** Stable empty shapes, so a null stream state never remounts a panel's memo. */
const NO_PLAYERS: CrashPlayer[] = []
const NO_TRENBALL: CrashTrenballBet[] = []
const NO_HISTORY: { roundIndex: number; crashPoint: number; hash?: string }[] = []

/**
 * Everything that should paint the board, except the live multiplier and the
 * server clock. Those two change on every tick. Putting them through setState
 * re-renders this whole tree ~20 times a second (and the chart every frame),
 * and Next's navigation is a transition — those urgent renders restart it, so
 * a sidebar click sits on the old page until the round stops painting.
 */
function boardSignature(state: CrashState): string {
  let sig = `${state.roundId}|${state.phase}|${state.phaseEndsAt}|${state.crashPoint}|${state.roundIndex}|${state.history.length}|${state.history[0]?.roundIndex ?? ''}`
  for (const player of state.players) {
    sig += `|${player.username}:${player.currency}:${player.wager}:${player.autoCashout}:${player.cashedOutAt}:${player.payout}:${player.balanceReady ? 1 : 0}`
  }
  sig += '#'
  for (const bet of state.trenball) {
    sig += `|${bet.username}:${bet.currency}:${bet.wager}:${bet.pick}:${bet.payout}:${bet.won ? 1 : 0}:${bet.paid ? 1 : 0}`
  }
  sig += '#'
  for (const key of Object.keys(state.trenballTotals)) {
    const row = state.trenballTotals[key]
    sig += `|${key}:${row?.count ?? 0}:${row?.staked ?? ''}`
  }
  return sig
}

export function CrashGame(): ReactElement {
  // Separate selectors: an object selector would return a fresh reference every
  // render and re-subscribe in a loop.
  const user = useSession((s) => s.user)
  const currency = useSession((s) => s.currency)
  const setBalance = useSession((s) => s.setBalance)
  const refresh = useSession((s) => s.refresh)
  const openAuth = useSession((s) => s.openAuth)
  const username = user?.username

  const [state, setState] = useState<CrashState | null>(null)
  const [mode, setMode] = useState<CrashMode>('classic')
  const [tab, setTab] = useState<BetTab>('manual')
  const [busy, setBusy] = useState(false)
  const [betError, setBetError] = useState('')
  const [countdownMs, setCountdownMs] = useState(0)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [queued, setQueued] = useState(false)
  const [trenballQueued, setTrenballQueued] = useState<TrenballBetRequest[]>([])
  const [trenballSubmitting, setTrenballSubmitting] = useState<TrenballPick[]>([])
  const submittingPicks = useRef(new Set<TrenballPick>())
  const latestSnapshot = useRef<CrashState | null>(null)
  /** Live curve. Updated every tick without re-rendering the bet list. */
  const serverMultiplierRef = useRef(1)
  const boardSig = useRef('')

  /**
   * Server clock minus ours. The countdown is drawn from `phaseEndsAt`, an
   * absolute server timestamp, so without this a client whose clock is a minute
   * fast would show a permanently expired round.
   */
  const skew = useRef(0)
  /** A manual bet committed mid-round, waiting for the window to open. */
  const queuedBet = useRef<CrashBetRequest | null>(null)
  /**
   * Trenball's queue: the picks committed while a round was in play, waiting for
   * the next betting window. A ref so the transition effect never reads a stale
   * copy, mirrored into state so the panel can draw and cancel them.
   */
  const trenballQueue = useRef<TrenballBetRequest[]>([])
  const settledRound = useRef<string | null>(null)
  const refreshedCashout = useRef<string | null>(null)
  const refreshedTrenball = useRef<string | null>(null)
  const queuedRound = useRef<string | null>(null)
  const phaseRef = useRef<Phase>('betting')

  useEffect(() => {
    const source = new EventSource('/api/crash')
    const onState = (event: Event) => {
      const next = JSON.parse((event as MessageEvent).data) as CrashState
      // Guarded: a snapshot from a server that predates the `now` field would
      // otherwise poison every countdown with NaN.
      skew.current = Number.isFinite(next.now) ? next.now - Date.now() : 0
      latestSnapshot.current = next
      serverMultiplierRef.current = next.multiplier
      if (holdPaint) return
      const sig = boardSignature(next)
      if (sig === boardSig.current) return
      boardSig.current = sig
      setState(next)
    }
    source.addEventListener('state', onState)
    return () => source.close()
  }, [])

  const phase = state?.phase ?? 'betting'
  phaseRef.current = phase
  const players = state?.players ?? NO_PLAYERS
  const trenballBets = state?.trenball ?? NO_TRENBALL
  const history = state?.history ?? NO_HISTORY

  /* ------------------------------------------------------------- countdown */

  // Local ticker so the countdown stays smooth between the server's pushes.
  useEffect(() => {
    if (phase !== 'betting' || !state) {
      setCountdownMs(0)
      return
    }
    const endsAt = state.phaseEndsAt
    const tick = () => {
      if (holdPaint) return
      setCountdownMs(Math.max(0, endsAt - (Date.now() + skew.current)))
    }
    tick()
    const id = setInterval(tick, 50)
    return () => clearInterval(id)
  }, [phase, state])

  /* ----------------------------------------------------------- my position */

  const me = useMemo(
    () => (username ? (players.find((p) => p.username === username) ?? null) : null),
    [players, username],
  )

  const myBet = useMemo(
    () =>
      me ? { wager: me.wager, autoCashout: me.autoCashout, cashedOutAt: me.cashedOutAt } : null,
    [me],
  )

  // balanceReady flips only after the payout credit commits. Refreshing on the
  // optimistic cash-out stored the pre-credit balance, and the session version
  // guard then refused the later correction.
  useEffect(() => {
    if (!state?.roundId || !username || me?.balanceReady !== true) return
    const key = username + ':' + state.roundId
    if (refreshedCashout.current === key) return
    refreshedCashout.current = key
    void refresh()
  }, [state?.roundId, username, me?.balanceReady, refresh])

  /* ---------------------------------------------------------------- money */

  const submitBet = useCallback(
    async (req: CrashBetRequest): Promise<boolean> => {
      setBetError('')
      const settleWager = holdWager(currency, req.stake)
      try {
        const res = await fetch('/api/crash/bet', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ currency, wager: req.stake, autoCashout: req.autoCashout }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? 'The bet was rejected')
        settleWager(data.balance)
        return true
      } catch (error) {
        settleWager()
        setBetError((error as Error).message)
        return false
      }
    },
    [currency],
  )

  /**
   * Betting phase: place it now. Mid-round: hold it and fire on the next window,
   * as BC.Game's "Bet (Next Round)" does. Nothing is debited until the bet
   * actually goes in, so a queued stake stays spendable until the round opens.
   */
  const handleBet = useCallback(
    async (req: CrashBetRequest): Promise<boolean> => {
      if (!user) {
        openAuth('login')
        return false
      }
      if (phaseRef.current === 'betting') {
        setBusy(true)
        try {
          return await submitBet(req)
        } finally {
          setBusy(false)
        }
      }
      queuedBet.current = req
      setQueued(true)
      return true
    },
    [openAuth, submitBet, user],
  )

  const cancelQueue = useCallback(() => {
    queuedBet.current = null
    setQueued(false)
  }, [])

  const handleCashout = useCallback(async () => {
    setBetError('')
    setBusy(true)
    try {
      const res = await fetch('/api/crash/cashout', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Cash out failed')
      setBalance(data.currency, data.balance)
    } catch (error) {
      setBetError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }, [setBalance])

  const submitTrenballBet = useCallback(
    async (req: TrenballBetRequest, roundId: string): Promise<boolean> => {
      if (submittingPicks.current.has(req.pick)) return false
      submittingPicks.current.add(req.pick)
      setTrenballSubmitting([...submittingPicks.current])
      const settleWager = holdWager(currency, req.stake)
      try {
        const res = await fetch('/api/crash/trenball', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ currency, wager: req.stake, pick: req.pick, roundId }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? 'The bet was rejected')
        settleWager(data.balance)
        return true
      } catch (error) {
        settleWager()
        setBetError((message) => [message, (error as Error).message].filter(Boolean).join(' · '))
        return false
      } finally {
        submittingPicks.current.delete(req.pick)
        setTrenballSubmitting([...submittingPicks.current])
      }
    },
    [currency],
  )

  /**
   * Betting phase: place it now. Mid-round: hold it and fire on the next window
   * — the same contract the classic panel runs on, one queue slot per pick
   * rather than one for the panel, because Trenball's four picks are four
   * independent bets. Nothing is debited until the bet actually goes in, so a
   * queued stake stays spendable until the round opens.
   */
  const handleTrenballBet = useCallback(
    async (req: TrenballBetRequest): Promise<boolean> => {
      if (!user) {
        openAuth('login')
        return false
      }
      if (submittingPicks.current.has(req.pick)) return false
      setBetError('')
      const round = latestSnapshot.current
      if (round?.phase === 'betting' && Date.now() + skew.current < round.phaseEndsAt) {
        const placed = await submitTrenballBet(req, round.roundId)
        if (placed) void refresh()
        return placed
      }
      // Replace rather than append: one queued stake per pick, so a second tap
      // on the same colour re-prices it instead of stacking a duplicate the
      // engine would reject the moment the window opened.
      trenballQueue.current = [...trenballQueue.current.filter((b) => b.pick !== req.pick), req]
      setTrenballQueued(trenballQueue.current)
      return true
    },
    [openAuth, refresh, submitTrenballBet, user],
  )

  const cancelTrenballQueue = useCallback((pick: TrenballPick) => {
    trenballQueue.current = trenballQueue.current.filter((b) => b.pick !== pick)
    setTrenballQueued(trenballQueue.current)
  }, [])

  useEffect(() => {
    queuedBet.current = null
    trenballQueue.current = []
    setQueued(false)
    setTrenballQueued([])
  }, [currency, username])

  /* ------------------------------------------------------ round transitions */

  // The queue fires on the TRANSITION into a betting window — this component
  // re-renders on every stream tick, so anything keyed off `phase === 'betting'`
  // alone would re-send on every frame.
  useEffect(() => {
    if (phase !== 'betting' || !state?.roundId || queuedRound.current === state.roundId) return
    queuedRound.current = state.roundId

    const pending = queuedBet.current
    const picks = trenballQueue.current

    if (pending) {
      queuedBet.current = null
      setQueued(false)
      setBusy(true)
      void submitBet(pending).finally(() => setBusy(false))
    }

    if (picks.length > 0) {
      if (Date.now() + skew.current >= state.phaseEndsAt) return
      trenballQueue.current = []
      setTrenballQueued([])
      setBetError('')
      const roundId = state.roundId
      void Promise.all(picks.map((pick) => submitTrenballBet(pick, roundId))).then((results) => {
        if (results.some(Boolean)) void refresh()
      })
    }
  }, [phase, state?.roundId, state?.phaseEndsAt, refresh, submitBet, submitTrenballBet])

  /**
   * One settled outcome per round, handed to the autobet machine. Identity is
   * load-bearing there — it folds an outcome in exactly once — so the object is
   * built once per round id and never rebuilt on a later tick.
   */
  useEffect(() => {
    if (!state || state.phase !== 'crashed') return

    if (settledRound.current !== state.roundId) {
      settledRound.current = state.roundId
      const mine = username ? state.players.find((p) => p.username === username) : undefined
      if (mine) {
        setOutcome({ won: mine.cashedOutAt !== null, multiplier: mine.cashedOutAt ?? 0, roundId: state.roundId, payout: mine.payout })
      }
    }

  }, [state, username])

  // Green pays once the curve reaches 2x, moon at 10x, red and crash at the bust.
  // `paid` flips only after that credit commits, so the header updates when the
  // pick is already right — not when the round clock runs out.
  useEffect(() => {
    if (!state || !username) return
    const paidPicks = state.trenball
      .filter((bet) => bet.username === username && bet.paid === true)
      .map((bet) => bet.pick)
      .sort()
      .join(',')
    if (!paidPicks) return
    const key = state.roundId + ':' + paidPicks
    if (refreshedTrenball.current === key) return
    refreshedTrenball.current = key
    // Read the wallet after the credit and pin it. A refresh that started
    // earlier (the bet itself) can still be in flight and would otherwise
    // write the pre-win balance back over this one.
    const currencies = [
      ...new Set(
        state.trenball
          .filter((bet) => bet.username === username && bet.paid === true)
          .map((bet) => bet.currency),
      ),
    ]
    void fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { balances?: Record<string, string> } | null) => {
        const balances = data?.balances
        if (!balances) {
          void refresh()
          return
        }
        for (const code of currencies) {
          const amount = balances[code]
          if (amount !== undefined) setBalance(code, amount)
        }
      })
      .catch(() => {
        void refresh()
      })
  }, [state, username, setBalance, refresh])

  /* ------------------------------------------------------------- derived UI */

  /**
   * Cash-outs to drop off the curve, oldest first — the chart keeps the newest.
   * The viewer's own is left out: it is pinned to the curve as `myCashout`
   * instead, and a label that falls away from a point that stays would read as
   * two different cash-outs.
   */
  const cashouts = useMemo<CrashCashoutLabel[]>(() => {
    if (!state) return []
    return players
      .filter((p) => p.cashedOutAt !== null && p.username !== username)
      .sort((a, b) => (a.cashedOutAt ?? 0) - (b.cashedOutAt ?? 0))
      .map((p) => ({
        id: `${state.roundId}:${p.username}`,
        username: p.username,
        multiplier: p.cashedOutAt ?? 1,
      }))
  }, [players, state, username])

  /**
   * Where the viewer got out, marked on the curve for the rest of the round.
   * Keyed on the three VALUES rather than on `me`, which is a fresh object on
   * every stream tick: the chart is memoised, and a marker that changed identity
   * ten times a second would re-render it for nothing.
   */
  const myCashout = useMemo<CrashOwnCashout | null>(
    () =>
      me && me.cashedOutAt !== null
        ? { multiplier: me.cashedOutAt, payout: me.payout, currency: me.currency }
        : null,
    [me?.cashedOutAt, me?.payout, me?.currency], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const myTrenballCashouts = useMemo<CrashTrenballCashout[]>(() => {
    if (!username || phase === 'betting') return []
    const current = state?.multiplier ?? 1
    const cp = state?.crashPoint ?? null
    const out: CrashTrenballCashout[] = []
    for (const bet of trenballBets) {
      if (bet.username !== username || !isTrenballPick(bet.pick)) continue
      if (bet.pick === 'green' && current >= TRENBALL_GREEN_AT) {
        out.push({
          pick: 'green',
          atMultiplier: TRENBALL_GREEN_AT,
          displayMultiplier: trenballDisplayMultiplier('green'),
          payout: bet.payout,
          currency: bet.currency,
        })
      } else if (bet.pick === 'moon' && current >= TRENBALL_MOON_AT) {
        out.push({
          pick: 'moon',
          atMultiplier: TRENBALL_MOON_AT,
          displayMultiplier: trenballDisplayMultiplier('moon'),
          payout: bet.payout,
          currency: bet.currency,
        })
      } else if (
        phase === 'crashed' &&
        cp !== null &&
        (bet.pick === 'red' || bet.pick === 'crash') &&
        trenballWins(bet.pick, cp)
      ) {
        out.push({
          pick: bet.pick,
          atMultiplier: cp,
          displayMultiplier: trenballDisplayMultiplier(bet.pick),
          payout: bet.payout,
          currency: bet.currency,
        })
      }
    }
    return out
  }, [username, phase, state?.multiplier, state?.crashPoint, trenballBets])

  /** Colour bets the panel can price — anything it cannot name is dropped. */
  const trenballRows = useMemo(
    () =>
      trenballBets.flatMap((bet) =>
        isTrenballPick(bet.pick)
          ? [{ username: bet.username, currency: bet.currency, wager: bet.wager, pick: bet.pick }]
          : [],
      ),
    [trenballBets],
  )

  const trenball = mode === 'trenball'

  // Keep Classic controls mounted, but only show them in the Classic market.
  const showClassic = !trenball

  const myPicks = useMemo(
    () =>
      username
        ? trenballRows
            .filter((bet) => bet.username === username)
            .map((bet) => ({ pick: bet.pick, wager: bet.wager }))
        : [],
    [trenballRows, username],
  )


  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 lg:flex-row">
        {/* The board: chart, then everything you bet with, in one card. */}
        <div className="panel flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="flex flex-col gap-2 p-3">
<CrashHistory history={history} />

            <div className="h-[18rem] sm:h-[20.5rem]">
              <CrashStage
                phase={phase}
                multiplier={state?.multiplier ?? 1}
                multiplierRef={serverMultiplierRef}
                crashPoint={state?.crashPoint ?? null}
                countdownMs={countdownMs}
                cashouts={cashouts}
                myCashout={myCashout}
                myTrenballCashouts={myTrenballCashouts}
              />
            </div>
          </div>

          {/*
            Manual | Auto — how a classic bet is placed. It heads the panel
            below, so it hides and returns with it.
          */}
          <div
            role="tablist"
            aria-label="Bet mode"
            className={cn(
              'flex border-t border-line-soft bg-elevated/25',
              !showClassic && 'hidden',
            )}
          >
            {BET_TABS.map((option) => {
              const active = tab === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(option.value)}
                  className={cn(
                    'relative flex-1 py-3.5 text-sm transition-colors',
                    active ? 'font-semibold text-ink' : 'font-medium text-muted hover:text-ink',
                  )}
                >
                  {option.label}
                  {active && (
                    <span aria-hidden className="absolute inset-x-0 bottom-0 h-[2px] bg-brand" />
                  )}
                </button>
              )
            })}
          </div>

          {/*
            Hidden rather than unmounted under Trenball: the autobet machine and
            any queued bet live in this component's state, so tearing it down
            would silently stop a running session.
          */}
          <div className={cn(!showClassic && 'hidden')}>
            <CrashControls
              roundId={state?.roundId ?? ''}
              phase={phase}
              mode={tab}
              active={showClassic}
              multiplier={state?.multiplier ?? 1}
              hasBet={me !== null}
              myBet={myBet}
              busy={busy}
              lastOutcome={outcome}
              queued={queued}
              queuedStake={queuedBet.current?.stake}
              onCancelQueue={cancelQueue}
              onBet={handleBet}
              onCashout={handleCashout}
            />
          </div>

          {trenball && (
            /*
              Carries the rule the Manual | Auto bar draws in classic mode, so
              the board is still fenced off from the chart when that bar is not
              there — and from the classic panel when a bet is still riding.
            */
            <div className="border-t border-line-soft p-3">
              <TrenballPanel
                phase={phase}
                myPicks={myPicks}
                queuedPicks={trenballQueued}
                onCancelQueue={cancelTrenballQueue}
                submittingPicks={trenballSubmitting}
                onBet={handleTrenballBet}
              />
            </div>
          )}
          {betError && <p role="status" className="px-4 pb-3 text-xs text-danger">{betError}</p>}
        </div>

        {/* The round's table, alongside the chart it belongs to. Classic and Trenball share this width. */}
        <div className="crash-market-tabs flex flex-col gap-2 lg:w-80 lg:shrink-0 xl:w-[24.5rem]">
          {/*
            The switch sits here, over the list, because that is where BC.Game
            puts it — but it drives both halves of the board: pick Trenball and
            the bet panel under the chart changes with this table.
          */}
          <Tabs options={CRASH_MODES} value={mode} onChange={setMode} label="Bet market" />
          <CrashPlayers
            mode={mode}
            players={players}
            phase={phase}
            currentUsername={username}
            trenball={trenballBets}
          />
        </div>
      </div>
    </section>
  )
}

/* -------------------------------------------------------------- the stage -- */

/**
 * Own render loop, so the 60fps curve does not drag the players list, the bet
 * panel and the Trenball board through a re-render with it.
 */
const CrashStage = memo(function CrashStage({
  phase,
  multiplier,
  multiplierRef,
  crashPoint,
  countdownMs,
  cashouts,
  myCashout,
  myTrenballCashouts,
}: {
  phase: Phase
  multiplier: number
  multiplierRef: RefObject<number>
  crashPoint: number | null
  countdownMs: number
  cashouts: CrashCashoutLabel[]
  myCashout: CrashOwnCashout | null
  myTrenballCashouts: CrashTrenballCashout[]
}): ReactElement {
  const live = useLiveMultiplier(phase, multiplierRef)
  return (
    <CrashChart
      phase={phase}
      multiplier={live}
      crashPoint={crashPoint}
      countdownMs={countdownMs}
      cashouts={cashouts}
      myCashout={myCashout}
      myTrenballCashouts={myTrenballCashouts}
    />
  )
})

/**
 * The server's multiplier, resampled onto the display's frame rate. The stream
 * is authoritative: every frame is computed from the last value it sent, using
 * the game's own curve, and is clamped so it never runs past that value. A
 * missed or late push therefore parks the line where the server left it instead
 * of inventing a number bets are not being settled against.
 */
function useLiveMultiplier(phase: Phase, serverMultiplierRef: RefObject<number>): number {
  const [value, setValue] = useState(1)
  const startAt = useRef(0)
  const serverMaxElapsed = useRef(0)
  const lastServer = useRef(0)

  useEffect(() => {
    if (phase !== 'running') {
      startAt.current = 0
      serverMaxElapsed.current = 0
      lastServer.current = 0
      setValue(1)
      return
    }
    let frame = 0
    const draw = () => {
      const server = Math.max(1, serverMultiplierRef.current)
      // Resync only when a new server tick arrives, same as before — once per
      // snapshot, not once per frame, or the curve chases the clock.
      if (server !== lastServer.current) {
        lastServer.current = server
        const serverElapsed = timeToMultiplier(server)
        // Never extrapolate more than one tick (~80ms) ahead of the server, so
        // the curve can never run past the true crash point during an SSE hiccup.
        serverMaxElapsed.current = serverElapsed + 80
        const inferredStart = performance.now() - serverElapsed
        if (startAt.current === 0) startAt.current = inferredStart
        else startAt.current += (inferredStart - startAt.current) * 0.25
      }
      const elapsed = Math.min(
        serverMaxElapsed.current,
        Math.max(0, performance.now() - startAt.current),
      )
      frame = requestAnimationFrame(draw)
      if (holdPaint) return
      const next = rawMultiplierAt(elapsed)
      setValue((prev) => (next > prev ? next : prev))
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [phase, serverMultiplierRef])

  return value
}
