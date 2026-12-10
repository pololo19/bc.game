'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react'
import { ChevronLeft, ChevronRight, Minus, Plus, Settings2, Eye, HelpCircle, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Tabs } from '@/components/ui/Tabs'
import { HOUSE_EDGE } from '@/lib/constants'
import { CURRENCIES, DECIMALS, fromMinor, toMinor } from '@/lib/currencies'
import { displayedBalance, useSession } from '@/store/session'
import { cn, formatMultiplier } from '@/lib/utils'

/*
 * Crash bet panel — Manual + a real autobet state machine.
 *
 * Money rule: every amount is carried as a bigint in minor units (8dp, see
 * lib/currencies) and only ever turned into a string at the edges. No float
 * arithmetic touches a stake, a payout or the session P/L, so a long martingale
 * run cannot drift. Multipliers are floats (they come off the wire that way) but
 * are folded in as integer basis points.
 */

type Phase = 'betting' | 'running' | 'crashed'
type Mode = 'manual' | 'auto'
type ScriptKind = 'Simple' | 'Martingale' | 'Payout Martingale' | 'Custom'
const BUILTIN_SCRIPTS: ScriptKind[] = ['Simple', 'Martingale', 'Payout Martingale']

type ProgressionMode = 'reset' | 'increase'

export interface CrashBetRequest {
  stake: string
  autoCashout: number | null
}

interface Props {
  phase: Phase
  roundId: string
  /**
   * Manual or Auto. Owned by the parent because the tab that switches it lives
   * in one bar with the Trenball switch, the way BC.Game lays the board out.
   */
  mode: Mode
  active?: boolean
  multiplier: number
  multiplierRef?: RefObject<number>
  hasBet: boolean
  myBet: { wager: string; autoCashout: number | null; cashedOutAt: number | null } | null
  busy: boolean
  lastOutcome: { won: boolean; multiplier: number; roundId: string; payout: string } | null
  /**
   * A manual bet committed while the round was in play, waiting for the next
   * betting window — BC.Game's "Bet (Next Round)". The parent owns the queue
   * (nothing is staked until the window opens); this panel only shows it and
   * offers the cancel.
   */
  queuedStake?: string
  queued?: boolean
  onCancelQueue?: () => void
  onBet: (req: CrashBetRequest) => Promise<boolean>
  onCashout: () => Promise<void>
}

const MIN_CASHOUT = 1.01
const MAX_CASHOUT = 1_000_000
const CASHOUT_STEP = 0.1
const AMOUNT_CHIPS = ['1', '10', '100', '1000']
const AMOUNT_CHIP_LABELS = ['1', '10', '100', '1.0k']
const CASHOUT_CHIPS = ['1.01', '2', '10', '100']

/**
 * The small text buttons that ride inside a boxed input (½, 2×). 32px rather
 * than 28: they sit in a 40px row, so this is the largest target the row can
 * hold, and it is the difference between a comfortable tap and a fiddly one.
 * They carry a focus ring like every other button in the app — these three
 * groups were the only ones in this panel without one.
 */
const INPUT_BUTTON =
  'h-8 shrink-0 rounded-md bg-elevated px-2.5 text-xs font-semibold text-muted transition-colors ' +
  'hover:bg-line hover:text-ink active:brightness-95 ' +
  'focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-brand'
/** A manual bet above this share of the balance asks for a second click. */
const LARGE_BET_DIVISOR = 4n

const PROGRESSION_TABS: { value: ProgressionMode; label: string }[] = [
  { value: 'reset', label: 'Reset' },
  { value: 'increase', label: 'Increase by' },
]

/* ------------------------------------------------------------------ parsing */

/** Digits and at most one dot — keeps the raw string, never a float. */
function sanitiseDecimal(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '')
  const dot = cleaned.indexOf('.')
  if (dot === -1) return cleaned
  return cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, '')
}

function sanitiseInteger(raw: string): string {
  return raw.replace(/[^0-9]/g, '')
}

/** Decimal string → minor units. Returns null for anything unusable. */
function parseMinor(text: string): bigint | null {
  const trimmed = text.trim()
  if (trimmed === '' || trimmed === '.') return null
  try {
    const value = toMinor(trimmed)
    return value < 0n ? null : value
  } catch {
    return null
  }
}

/** Percentage entry → a finite, sane number. Never NaN, never Infinity. */
function parsePercent(text: string): number {
  const value = Number(text)
  if (!Number.isFinite(value) || value < 0) return 0
  return Math.min(value, 10_000)
}

function parseCount(text: string): number {
  const value = Number(text)
  if (!Number.isFinite(value) || value < 0) return 0
  return Math.min(Math.floor(value), 1_000_000)
}

function clampMultiplier(value: number): number {
  if (!Number.isFinite(value) || value < 1) return 1
  return Math.min(value, MAX_CASHOUT)
}

/** Auto cash-out entry → a usable target, or null for "cash out by hand". */
function parseCashout(text: string): number | null {
  const trimmed = text.trim()
  if (trimmed === '' || trimmed === '.') return null
  const value = Number(trimmed)
  if (!Number.isFinite(value) || value < MIN_CASHOUT) return null
  return Math.min(value, MAX_CASHOUT)
}

/* -------------------------------------------------------------- minor units */

function floorToStep(amount: bigint, step: bigint): bigint {
  if (step <= 0n) return amount
  return amount - (amount % step)
}

/** Snap a stake to what the currency can actually display, floor at one step. */
function clampStake(amount: bigint, step: bigint): bigint {
  const snapped = floorToStep(amount < 0n ? 0n : amount, step)
  return snapped < step ? step : snapped
}

/** stake × multiplier, as integer basis points — no float multiplication. */
function payoutOf(stake: bigint, multiplier: number): bigint {
  const basis = BigInt(Math.round(clampMultiplier(multiplier) * 100))
  return (stake * basis) / 100n
}

/** stake grown by `percent`, e.g. 100% doubles it. */
function growStake(stake: bigint, percent: number, step: bigint): bigint {
  const safe = Number.isFinite(percent) ? Math.min(Math.max(percent, 0), 10_000) : 0
  const basis = BigInt(Math.round((100 + safe) * 100))
  return clampStake((stake * basis) / 10_000n, step)
}

function formatChance(value: number): string {
  if (!Number.isFinite(value)) return '0'
  if (value >= 1) return value.toFixed(2)
  return value.toPrecision(2)
}

/* ---------------------------------------------------------- autobet machine */

interface Progression {
  mode: ProgressionMode
  percent: number
}

interface AutoEngine {
  script: ScriptKind
  baseCashout: number | null
  currency: string
  running: boolean
  /** false = run until stopped. */
  limited: boolean
  /** Bets still to be placed. */
  remaining: number
  /** Stake to reset to, snapshotted when autobet started. */
  base: bigint
  /** Stake for the next bet. */
  stake: bigint
  /** Stake actually wagered on the round we are waiting to settle. */
  pendingStake: bigint
  /** True between placing a bet and settling it. */
  pending: boolean
  pendingRound: string | null
  placing: boolean
  completed: number
  profit: bigint
  step: bigint
  autoCashout: number | null
  onWin: Progression
  onLoss: Progression
  stopProfit: bigint | null
  stopLoss: bigint | null
}

interface AutoView {
  currency: string
  running: boolean
  limited: boolean
  remaining: number
  profit: bigint
  nextStake: bigint
  pending: boolean
  completed: number
}

function idleEngine(): AutoEngine {
  return {
    script: 'Simple',
    baseCashout: null,
    currency: 'USDT',
    running: false,
    limited: false,
    remaining: 0,
    base: 0n,
    stake: 0n,
    pendingStake: 0n,
    pending: false,
    pendingRound: null,
    placing: false,
    completed: 0,
    profit: 0n,
    step: 1n,
    autoCashout: null,
    onWin: { mode: 'reset', percent: 0 },
    onLoss: { mode: 'reset', percent: 0 },
    stopProfit: null,
    stopLoss: null,
  }
}

/* ------------------------------------------------------------------ compone */

export function CrashControls({
  phase,
  roundId,
  mode,
  active = true,
  multiplier,
  multiplierRef,
  hasBet,
  myBet,
  busy,
  lastOutcome,
  queued = false,
  queuedStake,
  onCancelQueue,
  onBet,
  onCashout,
}: Props): ReactElement {
  const user = useSession((s) => s.user)
  const balances = useSession((s) => s.balances)
  const currency = useSession((s) => s.currency)
  const visibleBalance = useSession((s) => displayedBalance(s, s.currency))
  const openAuth = useSession((s) => s.openAuth)

  const config = useMemo(
    () => CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0],
    [currency],
  )
  /** Smallest amount this currency can show — the stake quantum. */
  const step = useMemo(
    () => 10n ** BigInt(DECIMALS - config.displayDecimals),
    [config.displayDecimals],
  )
  /** A friendly ± increment for the amount stepper, scaled to the coin. */
  const amountStep = useMemo(() => {
    if (config.displayDecimals >= 6) return toMinor('0.001')
    if (config.displayDecimals >= 4) return toMinor('0.01')
    return toMinor('1')
  }, [config.displayDecimals])

  const [stakeText, setStakeText] = useState('1')
  const [cashoutText, setCashoutText] = useState('2.00')

  const [scriptEditor, setScriptEditor] = useState<ScriptKind | null>(null)
  const [customName, setCustomName] = useState('My script')
  const [hasCustomScript, setHasCustomScript] = useState(false)
  const [runningScript, setRunningScript] = useState<ScriptKind | null>(null)

  // Autobet configuration.
  const [betCount, setBetCount] = useState('0')
  const [onWinMode, setOnWinMode] = useState<ProgressionMode>('reset')
  const [onWinPercent, setOnWinPercent] = useState('50')
  const [onLossMode, setOnLossMode] = useState<ProgressionMode>('reset')
  const [onLossPercent, setOnLossPercent] = useState('100')
  const [stopProfitText, setStopProfitText] = useState('')
  const [stopLossText, setStopLossText] = useState('')

  // Settings row.
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [confirmLarge, setConfirmLarge] = useState(true)
  const [showProfit, setShowProfit] = useState(true)
  const [armed, setArmed] = useState(false)
  const [betStatus, setBetStatus] = useState<{ message: string; tone: 'info' | 'error' } | null>(null)

  const [auto, setAuto] = useState<AutoView>({
    currency: config.code,
    running: false,
    limited: false,
    remaining: 0,
    profit: 0n,
    nextStake: 0n,
    pending: false,
    completed: 0,
  })

  const engine = useRef<AutoEngine>(idleEngine())
  const prevPhase = useRef<Phase | null>(null)
  /** Round ID claimed before submitting, so repeated snapshots cannot place twice. */
  const actedThisRound = useRef<string | null>(null)
  /** The outcome object we have already folded in, so we never count it twice. */
  const settledOutcome = useRef<Props['lastOutcome']>(null)

  const balanceMinor = useMemo(() => parseMinor(balances[currency] ?? '0') ?? 0n, [balances, currency])
  const stakeMinor = parseMinor(stakeText)
  const cashout = parseCashout(cashoutText)
  const overBalance = stakeMinor !== null && stakeMinor > balanceMinor
  const chance = cashout === null ? null : ((1 - HOUSE_EDGE) * 100) / cashout

  const holding = hasBet && myBet !== null && myBet.cashedOutAt === null
  const canPlace = phase === 'betting' && !hasBet
  /** Mid-round, with no bet down: the stake can still be committed to the next one. */
  const canQueue = phase !== 'betting' && !queued
  const canCashout = phase === 'running' && holding

  /*
   * Latest props, mirrored into a ref so the transition effects can stay honest
   * about their dependencies (`phase` only) without ever reading stale values.
   * Declared before those effects so it always syncs first on a commit.
   */
  const latest = useRef({ hasBet, currency: config.code, onBet, lastOutcome, step, phase, roundId, balanceMinor, queued, active, mode, user })
  useEffect(() => {
    latest.current = { hasBet, currency: config.code, onBet, lastOutcome, step, phase, roundId, balanceMinor, queued, active, mode, user }
  })

  const publish = useCallback(() => {
    const e = engine.current
    setAuto({
      currency: e.currency,
      running: e.running,
      limited: e.limited,
      remaining: e.remaining,
      profit: e.profit,
      nextStake: e.stake,
      pending: e.pending || e.placing,
      completed: e.completed,
    })
  }, [])

  const stopAuto = useCallback(
    (message?: string, tone: 'info' | 'error' = 'info') => {
      const e = engine.current
      if (!e.running) return
      e.running = false
      publish()
      if (message) setBetStatus({ message, tone })
    },
    [publish],
  )

  /** Fold one resolved round into the session: P/L, next stake, limits. */
  const settleRound = useCallback(
    (outcome: NonNullable<Props['lastOutcome']>) => {
      const e = engine.current
      if (!e.pending || outcome.roundId !== e.pendingRound) return
      e.pending = false
      settledOutcome.current = outcome

      const staked = e.pendingStake
      const delta = (parseMinor(outcome.payout) ?? 0n) - staked
      e.completed += 1
      e.profit += delta

      if (e.script === 'Payout Martingale' && e.baseCashout !== null) {
        e.autoCashout = outcome.won ? e.baseCashout : Math.min(MAX_CASHOUT, (e.autoCashout ?? e.baseCashout) * 2)
      }
      const rule = outcome.won ? e.onWin : e.onLoss
      e.stake =
        rule.mode === 'reset' ? clampStake(e.base, e.step) : growStake(staked, rule.percent, e.step)

      if (!e.running) { publish(); return }

      if (e.stopProfit !== null && e.profit >= e.stopProfit) {
        publish()
        stopAuto('Autobet stopped — profit target reached.')
        return
      }
      if (e.stopLoss !== null && -e.profit >= e.stopLoss) {
        publish()
        stopAuto('Autobet stopped — loss limit reached.')
        return
      }
      if (e.limited && e.remaining <= 0) {
        publish()
        stopAuto('Autobet finished.')
        return
      }
      publish()
    },
    [publish, stopAuto],
  )

  /** Place exactly one autobet for the current betting window. */
  const placeAutoBet = useCallback(async () => {
    const e = engine.current
    if (!e.running || e.pending || e.placing || actedThisRound.current === latest.current.roundId) return
    if (!latest.current.active || latest.current.mode !== 'auto' || !latest.current.user) return
    if (latest.current.phase !== 'betting' || !latest.current.roundId || latest.current.queued) return
    if (latest.current.hasBet) return // a manual bet already owns this round
    if (e.limited && e.remaining <= 0) {
      stopAuto('Autobet finished.')
      return
    }
    // Claimed synchronously: an await below must not let a second call through.
    actedThisRound.current = latest.current.roundId

    const stake = clampStake(e.stake, e.step)
    e.stake = stake
    if (e.stopLoss !== null && stake - e.profit >= e.stopLoss) {
      stopAuto('Autobet stopped — the next bet would reach the loss limit.')
      return
    }
    if (stake > latest.current.balanceMinor) {
      stopAuto('Autobet stopped — insufficient balance.', 'error')
      return
    }
    e.placing = true
    e.pendingRound = latest.current.roundId
    publish()
    const ok = await latest.current.onBet({
      stake: fromMinor(stake, latest.current.currency),
      autoCashout: e.autoCashout,
    })
    // A Stop→Start during the round-trip installs a *new* engine object; the
    // identity check keeps this reply from landing on the wrong session.
    if (engine.current !== e) return
    e.placing = false
    if (!ok) {
      stopAuto('Autobet stopped — the bet could not be placed.', 'error')
      publish()
      return
    }
    e.pending = true
    e.pendingStake = stake
    if (e.limited) e.remaining = Math.max(0, e.remaining - 1)
    publish()
    const outcome = latest.current.lastOutcome
    if (outcome && outcome.roundId === e.pendingRound) settleRound(outcome)
  }, [publish, settleRound, stopAuto])

  /*
   * Settle as soon as the parent reports an outcome. The betting-transition
   * effect below is the backstop if that never lands.
   */
  useEffect(() => {
    if (!lastOutcome || lastOutcome === settledOutcome.current) return
    const e = engine.current
    if (!e.pending) return
    settleRound(lastOutcome)
  }, [lastOutcome, settleRound])

  /*
   * The one place autobet fires: the TRANSITION into a betting window. Betting
   * lasts seconds and this component re-renders on every multiplier tick, so
   * anything keyed off `phase === 'betting'` alone would bet on every frame.
   */
  useEffect(() => {
    const previous = prevPhase.current
    prevPhase.current = phase
    if (previous === phase && actedThisRound.current === roundId) return
    if (phase !== 'betting') return

    const e = engine.current

    if (e.pending) {
      const outcome = latest.current.lastOutcome
      if (outcome && outcome !== settledOutcome.current && outcome.roundId === e.pendingRound) {
        settleRound(outcome)
      } else {
        // We wagered but nothing came back to settle against — refuse to guess.
        e.pending = false
        publish()
        stopAuto('Autobet stopped — the last round could not be settled.', 'error')
      }
      if (!engine.current.running) return
    }

    void placeAutoBet()
  }, [phase, roundId, placeAutoBet, settleRound, stopAuto, publish])

  // A fresh round, or a different amount, re-arms the large-bet confirmation.
  useEffect(() => {
    setArmed(false)
  }, [phase, stakeText])

  // Switching currency invalidates a running session's minor-unit maths.
  useEffect(() => {
    stopAuto('Autobet stopped — currency changed.')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.code])

  useEffect(() => {
    if (!user || mode !== 'auto' || !active) stopAuto('Autobet stopped.')
  }, [user, mode, active, stopAuto])

  /* --------------------------------------------------------------- actions */

  function adjustStake(fn: (value: bigint) => bigint) {
    const current = stakeMinor ?? 0n
    const next = fn(current)
    setStakeText(fromMinor(next < 0n ? 0n : next, config.code))
  }

  function adjustCashout(delta: number) {
    const current = cashout ?? MIN_CASHOUT
    const next = Math.min(MAX_CASHOUT, Math.max(MIN_CASHOUT, current + delta))
    setCashoutText(next.toFixed(2))
  }

  async function handleManualBet() {
    setBetStatus(null)
    if (stakeMinor === null || stakeMinor < step) {
      setBetStatus({ message: 'Enter a bet amount', tone: 'error' })
      return
    }
    if (stakeMinor > balanceMinor) {
      setBetStatus({ message: `Not enough ${config.code}`, tone: 'error' })
      return
    }
    if (confirmLarge && balanceMinor > 0n && stakeMinor * LARGE_BET_DIVISOR > balanceMinor && !armed) {
      setArmed(true)
      return
    }
    setArmed(false)
    await onBet({ stake: fromMinor(clampStake(stakeMinor, step), config.code), autoCashout: cashout })
  }

  function startAuto(script: ScriptKind = 'Custom') {
    if (!user) { openAuth('login'); return }
    if (engine.current.running || engine.current.pending || engine.current.placing || busy || queued) return
    setBetStatus(null)
    if (cashout === null) {
      setBetStatus({ message: 'Enter an auto cash out of at least 1.01×', tone: 'error' })
      return
    }
    if (stakeMinor === null || stakeMinor < step) {
      setBetStatus({ message: 'Enter a base bet amount', tone: 'error' })
      return
    }
    if (stakeMinor > balanceMinor) {
      setBetStatus({ message: `Not enough ${config.code}`, tone: 'error' })
      return
    }
    const base = clampStake(stakeMinor, step)
    const count = parseCount(betCount)

    setScriptEditor(null)
    setRunningScript(script)
    engine.current = {
      script,
      baseCashout: cashout,
      currency: config.code,
      running: true,
      limited: count > 0,
      remaining: count,
      base,
      stake: base,
      pendingStake: 0n,
      pending: false,
      pendingRound: null,
      placing: false,
      completed: 0,
      profit: 0n,
      step,
      autoCashout: cashout,
      onWin: { mode: script === 'Custom' ? onWinMode : 'reset', percent: parsePercent(onWinPercent) },
      onLoss: { mode: script === 'Custom' ? onLossMode : script === 'Martingale' ? 'increase' : 'reset', percent: script === 'Martingale' ? 100 : parsePercent(onLossPercent) },
      stopProfit: (parseMinor(stopProfitText) ?? 0n) > 0n ? parseMinor(stopProfitText) : null,
      stopLoss: (parseMinor(stopLossText) ?? 0n) > 0n ? parseMinor(stopLossText) : null,
    }
    // Never settle against an outcome that predates this session.
    settledOutcome.current = lastOutcome
    publish()

    // Jump straight in if we are already inside a betting window.
    if (phase === 'betting') void placeAutoBet()
  }

  /* ---------------------------------------------------------------- render */

  const profitOnWin =
    stakeMinor !== null && cashout !== null
      ? fromMinor(payoutOf(stakeMinor, cashout) - stakeMinor, config.code)
      : null

  const manualLabel = queued
    ? 'Cancel queued bet'
    : canPlace
      ? 'Bet'
      : !hasBet
        ? 'Bet (Next Round)'
        : myBet?.cashedOutAt != null
          ? 'Cashed out'
          : phase === 'betting'
            ? 'Bet placed'
            : 'Riding this round'

  const primary: ReactNode = !user ? (
    <Button size="xl" className="bz-play h-14 w-full text-base text-white" onClick={() => openAuth('login')}>
      Sign in to play
    </Button>
  ) : canCashout ? (
    <Button
      size="xl"
      variant="gold"
      className="h-14 w-full text-base"
      loading={busy}
      onClick={() => void onCashout()}
    >
      <LiveCashoutLabel
        wager={myBet?.wager ?? stakeText}
        currency={config.code}
        fallbackMultiplier={multiplier}
        multiplierRef={multiplierRef}
      />
    </Button>
  ) : mode === 'auto' ? (
    <Button size="xl" variant="gold" className="h-14 w-full text-base" disabled>
      Cash Out
    </Button>
  ) : queued ? (
    <Button
      size="xl"
      className="bz-play h-14 w-full flex-col gap-0 text-white hover:opacity-90"
      onClick={() => onCancelQueue?.()}
    >
      <span className="tabular text-sm font-bold">
        {fromMinor(parseMinor(queuedStake ?? stakeText) ?? 0n, config.code)} {config.code} Bet Queued
      </span>
      <span className="text-xs font-medium">Click to cancel</span>
    </Button>
  ) : (
    <Button
      size="xl"
      className="bz-play h-14 w-full text-base text-white"
      loading={busy}
      disabled={(!canPlace && !canQueue) || overBalance || stakeMinor === null}
      onClick={() => void handleManualBet()}
    >
      {armed ? 'Press again to confirm' : canPlace || canQueue ? 'Bet' : manualLabel}
    </Button>
  )

  const amountControls = (
<fieldset disabled={auto.running || auto.pending} className={cn('grid min-w-0 gap-3 p-4 disabled:opacity-60', 'sm:grid-cols-2')}>
        {/* Amount ---------------------------------------------------------- */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted">
            <span>Bet Amount</span>
            <span className="tabular text-faint">
              {visibleBalance} {config.code}
            </span>
          </div>
          <div
            className={cn(
              'flex items-center gap-1 rounded-lg border bg-surface pr-1 pl-3 transition-colors focus-within:border-brand/60',
              overBalance ? 'border-danger/60' : 'border-line',
            )}
          >
            <input
              aria-label="Bet amount"
              inputMode="decimal"
              value={stakeText}
              disabled={mode === 'auto' && auto.running}
              onChange={(e) => setStakeText(sanitiseDecimal(e.target.value))}
              className="tabular h-10 w-full min-w-0 bg-transparent text-sm outline-none disabled:opacity-60"
            />
            <span className="shrink-0 pr-0.5 font-bold" style={{ color: config.color }}>
              {config.symbol}
            </span>
            <button
              type="button"
              onClick={() => adjustStake((v) => v / 2n)}
              className={INPUT_BUTTON}
            >
              ½
            </button>
            <button
              type="button"
              onClick={() => adjustStake((v) => v * 2n)}
              className={INPUT_BUTTON}
            >
              2×
            </button>
            {/* `gap-px` over a `bg-line` ground draws the divider between the
                two halves without an extra element. */}
            <div className="flex shrink-0 gap-px overflow-hidden rounded-md bg-line">
              <IconButton
                label="Decrease amount"
                onClick={() => adjustStake((v) => (v > amountStep ? v - amountStep : 0n))}
              >
                <Minus className="size-4" />
              </IconButton>
              <IconButton label="Increase amount" onClick={() => adjustStake((v) => v + amountStep)}>
                <Plus className="size-4" />
              </IconButton>
            </div>
          </div>
          {overBalance && <p className="mt-1 text-xs text-danger">Not enough {config.code}</p>}
          {showProfit && profitOnWin !== null && mode === 'manual' && (
            <p className="mt-1 text-xs text-muted">
              Profit on win{' '}
              <span className="tabular font-semibold text-ink">
                {profitOnWin} {config.code}
              </span>
            </p>
          )}
          <div className="mt-1.5 grid grid-cols-4 gap-1.5">
            {AMOUNT_CHIPS.map((value, i) => (
              <Chip
                key={value}
                label={AMOUNT_CHIP_LABELS[i]}
                onClick={() => setStakeText(value)}
              />
            ))}
          </div>
        </div>

        {/* Auto cash out --------------------------------------------------- */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted">
            <span>Auto cash out</span>
            {chance === null ? (
              <span className="text-faint">Manual only</span>
            ) : (
              <span className="text-faint">
                Chance <span className="tabular font-semibold text-ink">{formatChance(chance)}%</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-line bg-surface pr-1 pl-3 transition-colors focus-within:border-brand/60">
            <input
              aria-label="Auto cash out multiplier"
              inputMode="decimal"
              placeholder="—"
              value={cashoutText}
              disabled={mode === 'auto' && auto.running}
              onChange={(e) => setCashoutText(sanitiseDecimal(e.target.value))}
              className="tabular h-10 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-faint disabled:opacity-60"
            />
            <span className="shrink-0 pr-0.5 text-xs text-faint">×</span>
            <IconButton
              label="Clear auto cash out"
              className="rounded-md"
              onClick={() => setCashoutText('')}
            >
              <X className="size-4" />
            </IconButton>
            <div className="flex shrink-0 gap-px overflow-hidden rounded-md bg-line">
              <IconButton label="Lower auto cash out" onClick={() => adjustCashout(-CASHOUT_STEP)}>
                <ChevronLeft className="size-4" />
              </IconButton>
              <IconButton label="Raise auto cash out" onClick={() => adjustCashout(CASHOUT_STEP)}>
                <ChevronRight className="size-4" />
              </IconButton>
            </div>
          </div>
          <div className="mt-1.5 grid grid-cols-4 gap-1.5">
            {CASHOUT_CHIPS.map((value) => (
              <Chip
                key={value}
                label={value}
                onClick={() => setCashoutText(value)}
              />
            ))}
          </div>
        </div>
      </fieldset>
  )

  return (
    <div className="flex w-full flex-col">
      {/*
        The bar runs the full width under the chart, as on BC.Game: one centred
        action, then amount and auto cash out side by side. Nothing a player
        needs mid-round is more than a glance from the curve.
      */}
      <div className="flex flex-col items-center gap-2 px-4 pt-5 pb-3">
        <div className="w-full max-w-[420px]">{primary}</div>

        {mode === 'auto' && canCashout && auto.running && (
          <Button
            size="sm"
            variant="secondary"
            className="w-full max-w-sm"
            onClick={() => stopAuto('Autobet stopped.')}
          >
            Stop autobet
          </Button>
        )}
      </div>

      {mode === 'manual' && amountControls}
      {betStatus && scriptEditor === null && (
        <p role="status" className={cn('px-4 pb-3 text-xs', betStatus.tone === 'error' ? 'text-danger' : 'text-muted')}>
          {betStatus.message}
        </p>
      )}

      {/* Autobet ----------------------------------------------------------- */}
      {mode === 'auto' && (
        <div className="flex flex-col gap-3 px-3 pb-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {[...BUILTIN_SCRIPTS, ...(hasCustomScript ? (['Custom'] as const) : [])].map((script) => {
              const active = runningScript === script && (auto.running || auto.pending)
              return (
                <div
                  key={script}
                  className="flex h-10 min-w-[9.5rem] flex-1 items-center gap-1 rounded-lg bg-surface py-1 pl-3 pr-1 sm:min-w-0 sm:flex-none sm:basis-[calc(33.333%-0.375rem)]"
                >
                  <span className="min-w-0 flex-1 truncate text-sm text-muted">
                    {script === 'Custom' ? customName : script}
                  </span>
                  <button
                    type="button"
                    aria-label={`View ${script} script`}
                    onClick={() => setScriptEditor(scriptEditor === script ? null : script)}
                    className="grid size-8 place-items-center rounded text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    <Eye className="size-4" />
                  </button>
                  <button
                    type="button"
                    disabled={
                      (auto.pending && !auto.running) ||
                      ((auto.running || auto.pending) && runningScript !== script)
                    }
                    onClick={() =>
                      auto.running && runningScript === script
                        ? stopAuto('Autobet stopped.')
                        : startAuto(script)
                    }
                    className={cn(
                      'h-8 min-w-12 rounded-md px-3 text-xs font-bold disabled:opacity-40 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-brand',
                      active ? 'bg-brand text-white' : 'bg-elevated text-ink',
                    )}
                  >
                    {runningScript === script && auto.running
                      ? 'Stop'
                      : runningScript === script && auto.pending
                        ? 'Wait'
                        : 'Run'}
                  </button>
                </div>
              )
            })}
            <button
              type="button"
              disabled={auto.running || auto.pending}
              onClick={() => {
                setHasCustomScript(true)
                setScriptEditor('Custom')
              }}
              className="px-1 text-sm font-medium text-muted underline-offset-2 hover:text-ink hover:underline disabled:opacity-40"
            >
              Add a script
            </button>
          </div>

          <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted">
            <HelpCircle className="mt-0.5 size-3.5 shrink-0" />
            <span>
              Use of scripts is optional. You are responsible for the bets they place.{' '}
              <button
                type="button"
                onClick={() => setScriptEditor(scriptEditor ? null : 'Simple')}
                className="font-semibold text-brand hover:underline"
              >
                Help?
              </button>
            </span>
          </p>

          <p className="text-xs text-muted" role="status">
            {auto.running
              ? auto.pending
                ? 'Auto Bet active'
                : 'Waiting for next round'
              : auto.pending
                ? 'Stopping after current bet'
                : auto.completed > 0
                  ? 'Auto Bet stopped'
                  : 'Waiting for next round'}{' '}
            · {auto.currency || config.code}
          </p>

          <div className="grid grid-cols-4 gap-2 rounded-lg border border-line bg-surface px-2 py-3 text-center sm:px-3">
            <Stat label="Played" value={String(auto.completed)} />
            <Stat label="Bets left" value={auto.limited ? String(auto.remaining) : '∞'} />
            <Stat
              label="Profit"
              value={fromMinor(auto.profit, auto.currency || config.code)}
              tone={auto.profit > 0n ? 'brand' : auto.profit < 0n ? 'danger' : 'ink'}
            />
            <Stat
              label="Next bet"
              value={fromMinor(auto.nextStake > 0n ? auto.nextStake : stakeMinor ?? 0n, auto.currency || config.code)}
            />
          </div>

          {/*
            Keep the win/loss rules paired, followed by the two session limits.
          */}
          {scriptEditor !== null && <Modal open onClose={() => setScriptEditor(null)} title={scriptEditor === 'Custom' ? 'Custom script' : scriptEditor} className="max-w-lg">
          {amountControls}
          {betStatus && (
            <p role="status" className={cn('mb-3 text-xs', betStatus.tone === 'error' ? 'text-danger' : 'text-muted')}>
              {betStatus.message}
            </p>
          )}
          <p className="mb-3 text-xs text-muted">{scriptEditor === 'Simple' ? 'Repeats your base amount and cash-out target each round.' : scriptEditor === 'Martingale' ? 'Doubles the bet after a loss and resets to the base amount after a win.' : scriptEditor === 'Payout Martingale' ? 'Keeps the bet amount fixed, doubles the cash-out target after a loss, and resets it after a win.' : 'Name your script and configure its bet progression and session limits below.'}</p>
          {scriptEditor === 'Custom' && <input aria-label="Script name" value={customName} onChange={event => setCustomName(event.target.value)} disabled={auto.running || auto.pending} className="mb-3 h-9 w-full rounded-lg bg-surface px-3 text-sm text-ink" />}
          <fieldset disabled={auto.running || auto.pending} className="grid min-w-0 gap-3 disabled:opacity-60 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field label="Number of bets" hint={<span className="text-faint">0 = until stopped</span>}>
              <BoxedInput
                ariaLabel="Number of bets"
                value={betCount}
                disabled={auto.running}
                onChange={(v) => setBetCount(sanitiseInteger(v))}
                suffix={
                  <span className="text-xs text-faint">
                    {parseCount(betCount) === 0 ? '∞' : 'bets'}
                  </span>
                }
              />
            </Field></div>

            {scriptEditor === 'Custom' && <ProgressionField
              label="On win"
              mode={onWinMode}
              percent={onWinPercent}
              disabled={auto.running}
              onModeChange={setOnWinMode}
              onPercentChange={(v) => setOnWinPercent(sanitiseDecimal(v))}
            />}
            {scriptEditor === 'Custom' && <ProgressionField
              label="On loss"
              mode={onLossMode}
              percent={onLossPercent}
              disabled={auto.running}
              onModeChange={setOnLossMode}
              onPercentChange={(v) => setOnLossPercent(sanitiseDecimal(v))}
            />}

            <div className="grid grid-cols-2 gap-3 sm:col-span-2">
              <Field label="Stop on win">
                <BoxedInput
                  ariaLabel="Stop on win"
                  value={stopProfitText}
                  placeholder="0.00"
                  disabled={auto.running}
                  onChange={(v) => setStopProfitText(sanitiseDecimal(v))}
                  suffix={
                    <span className="text-xs font-bold" style={{ color: config.color }}>
                      {config.symbol}
                    </span>
                  }
                />
              </Field>
              <Field label="Stop on loss">
                <BoxedInput
                  ariaLabel="Stop on loss"
                  value={stopLossText}
                  placeholder="0.00"
                  disabled={auto.running}
                  onChange={(v) => setStopLossText(sanitiseDecimal(v))}
                  suffix={
                    <span className="text-xs font-bold" style={{ color: config.color }}>
                      {config.symbol}
                    </span>
                  }
                />
              </Field>
            </div>
          </fieldset>
          <p className="text-[11px] text-faint">0 means no limit. Stop on win uses net session profit. Stop on loss checks the next stake before betting. Stopping leaves an accepted bet active until it settles.</p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setScriptEditor(null)}>Done</Button>
            <Button disabled={auto.pending && !auto.running} onClick={() => auto.running ? stopAuto('Autobet stopped.') : startAuto(scriptEditor)}>{auto.running ? 'Stop' : 'Run script'}</Button>
          </div>
          </Modal>}
        </div>
      )}

      {/* Settings — BC.Game parks this bottom-right under the manual fields. */}
      {mode === 'manual' && (
        <div className="border-t border-line-soft px-4 py-2.5">
          <div className="flex justify-end">
            <button
              type="button"
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen((open) => !open)}
              className="inline-flex items-center gap-1.5 rounded-md bg-elevated px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:text-ink"
            >
              <Settings2 className="size-3.5" />
              Settings
            </button>
          </div>
          {settingsOpen && (
            <div className="animate-rise mt-2 grid gap-1 sm:grid-cols-2">
              <Toggle
                label="Confirm large bets"
                checked={confirmLarge}
                onChange={setConfirmLarge}
                hint="Over a quarter of your balance"
              />
              <Toggle label="Show profit on win" checked={showProfit} onChange={setShowProfit} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/* ----------------------------------------------------------------- bits */

/**
 * Square icon target. Left unrounded so a pair can sit flush inside one pill;
 * a lone one passes `rounded-md` for itself.
 */
function IconButton({
  label,
  onClick,
  children,
  disabled,
  className,
}: {
  label: string
  onClick: () => void
  children: ReactNode
  disabled?: boolean
  className?: string
}): ReactElement {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'grid size-8 shrink-0 place-items-center bg-elevated text-muted transition-colors',
        'hover:bg-line hover:text-ink active:brightness-95 disabled:opacity-40',
        'focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-brand',
        className,
      )}
    >
      {children}
    </button>
  )
}

/**
 * A quick-set shortcut. It carries NO selected state: pressing "10" writes 10
 * into the field and that is the whole of it — the field itself is where the
 * current value lives, and the player edits it freely afterwards, so a chip
 * left lit would go on claiming a value that is no longer in the box. Every
 * chip therefore looks identical, and the only feedback is hover and press.
 */
function Chip({ label, onClick }: { label: string; onClick: () => void }): ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex h-8 items-center justify-center rounded-lg bg-elevated/55 text-xs font-bold text-muted',
        'transition-colors hover:bg-elevated hover:text-ink active:brightness-95',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
      )}
    >
      {label}
    </button>
  )
}

function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: ReactNode
  children: ReactNode
}): ReactElement {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted">
        <span>{label}</span>
        {hint}
      </div>
      {children}
    </div>
  )
}

function BoxedInput({
  ariaLabel,
  value,
  onChange,
  suffix,
  placeholder,
  disabled,
}: {
  ariaLabel: string
  value: string
  onChange: (value: string) => void
  suffix?: ReactNode
  placeholder?: string
  disabled?: boolean
}): ReactElement {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 transition-colors focus-within:border-brand/60">
      <input
        aria-label={ariaLabel}
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="tabular h-9 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-faint disabled:opacity-60"
      />
      {suffix && <span className="shrink-0">{suffix}</span>}
    </div>
  )
}

function ProgressionField({
  label,
  mode,
  percent,
  disabled,
  onModeChange,
  onPercentChange,
}: {
  label: string
  mode: ProgressionMode
  percent: string
  disabled: boolean
  onModeChange: (mode: ProgressionMode) => void
  onPercentChange: (value: string) => void
}): ReactElement {
  return (
    <Field label={label}>
      <div className="flex flex-col gap-1.5">
        <Tabs
          size="sm"
          options={PROGRESSION_TABS}
          value={mode}
          className={disabled ? 'pointer-events-none opacity-60' : undefined}
          onChange={onModeChange}
        />
        {mode === 'increase' && (
          <BoxedInput
            ariaLabel={`${label} increase percentage`}
            value={percent}
            disabled={disabled}
            onChange={onPercentChange}
            suffix={<span className="text-xs text-faint">%</span>}
          />
        )}
      </div>
    </Field>
  )
}

function Stat({
  label,
  value,
  tone = 'ink',
}: {
  label: string
  value: string
  tone?: 'ink' | 'brand' | 'danger'
}): ReactElement {
  return (
    <div className="min-w-0">
      <p className="truncate text-[10px] tracking-wide text-muted uppercase">{label}</p>
      <p
        className={cn(
          'tabular truncate text-sm font-semibold',
          tone === 'brand' ? 'text-brand' : tone === 'danger' ? 'text-danger' : 'text-ink',
        )}
      >
        {value}
      </p>
    </div>
  )
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (value: boolean) => void
}): ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center justify-between gap-3 rounded-lg px-1 py-1.5 text-left transition-colors hover:bg-elevated"
    >
      <span className="min-w-0">
        <span className="block text-xs text-ink">{label}</span>
        {hint && <span className="block text-[10px] text-faint">{hint}</span>}
      </span>
      <span
        className={cn(
          'relative h-5 w-9 shrink-0 rounded-full transition-colors',
          checked ? 'bg-brand' : 'bg-line',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 size-4 rounded-full bg-surface transition-all',
            checked ? 'left-[1.125rem]' : 'left-0.5',
          )}
        />
      </span>
    </button>
  )
}

/** Live Cash Out button readout: shows both expected payout and current multiplier. */
function LiveCashoutLabel({
  wager,
  currency,
  fallbackMultiplier,
  multiplierRef,
}: {
  wager: string
  currency: string
  fallbackMultiplier: number
  multiplierRef?: RefObject<number>
}): ReactElement {
  const [live, setLive] = useState(() => Math.max(1, multiplierRef?.current ?? fallbackMultiplier))

  useEffect(() => {
    if (!multiplierRef) {
      setLive(Math.max(1, fallbackMultiplier))
      return
    }
    let frame = 0
    const tick = () => {
      const next = Math.max(1, multiplierRef.current)
      setLive((prev) => (Math.floor(next * 100) !== Math.floor(prev * 100) ? next : prev))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [multiplierRef, fallbackMultiplier])

  const stakeMinor = parseMinor(wager) ?? 0n
  const expected = fromMinor(payoutOf(stakeMinor, live), currency)

  return (
    <span className="tabular tabular-nums inline-flex items-baseline gap-1.5">
      <span>Cash Out</span>
      <span>{expected}</span>
    </span>
  )
}
