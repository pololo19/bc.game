'use client'

import { useEffect, useMemo, useState } from 'react'
import { Lock, ShieldCheck } from 'lucide-react'
import { BetControls } from '@/components/shared/BetControls'
import { Button } from '@/components/ui/Button'
import { PriceChart, formatMove, formatPrice } from './PriceChart'
import { CURRENCIES } from '@/lib/currencies'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { cn } from '@/lib/utils'

/**
 * Shapes mirror the payload of GET /api/predictions rather than importing the
 * engine's types: `lib/prediction-engine` and `lib/price-feed` both start with
 * `import 'server-only'`, which would poison this client bundle. Same reason the
 * 1.98x multiplier, the tick count and the asset list are read off the stream
 * instead of imported — the server stays the single source of truth for them.
 */

type Phase = 'betting' | 'locked' | 'settled'
type Direction = 'up' | 'down'
type Outcome = Direction | 'flat'
type BetResult = 'won' | 'lost' | 'push'

interface PredictionPlayer {
  username: string
  currency: string
  stake: string
  direction: Direction
  payout: string
  result: BetResult | null
}

interface PredictionHistoryEntry {
  roundIndex: number
  openPrice: number
  closePrice: number
  outcome: Outcome
  hash: string
  serverSeed: string
}

interface AssetState {
  asset: string
  name: string
  color: string
  sigma: number
  roundId: string
  roundIndex: number
  phase: Phase
  hash: string
  serverSeed: string | null
  openPrice: number
  price: number
  closePrice: number | null
  outcome: Outcome | null
  ticks: number[]
  pricePath: number[] | null
  phaseEndsAt: number
  tickMs: number
  steps: number
  winMultiplier: number
  players: PredictionPlayer[]
  pool: { up: string; down: string; upCount: number; downCount: number }
  history: PredictionHistoryEntry[]
}

interface PredictionState {
  assets: AssetState[]
}

interface BetResponse {
  potentialPayout: string
  currency: string
  balance: string
  error?: string
}

interface AssetTab {
  asset: string
  name: string
}

/** Rendered before the stream connects, so the tab row does not pop in. */
const PLACEHOLDER_ASSETS: AssetTab[] = [
  { asset: 'BTC', name: 'Bitcoin' },
  { asset: 'ETH', name: 'Ethereum' },
  { asset: 'SOL', name: 'Solana' },
]

const PHASE_STEPS: { phase: Phase; label: string }[] = [
  { phase: 'betting', label: 'Betting' },
  { phase: 'locked', label: 'Running' },
  { phase: 'settled', label: 'Settled' },
]

export function PredictionPanel() {
  // Separate selectors: an object selector returns a fresh reference every
  // render and re-subscribes in a loop.
  const currency = useSession((s) => s.currency)
  const balances = useSession((s) => s.balances)
  const user = useSession((s) => s.user)
  const setBalance = useSession((s) => s.setBalance)
  const username = user?.username

  const [state, setState] = useState<PredictionState | null>(null)
  const [selected, setSelected] = useState('BTC')
  const [stake, setStake] = useState('1')
  const [busy, setBusy] = useState(false)
  // Starts at 0 on both server and client so the first paint matches; the
  // effect below is the only place a clock is read.
  const [now, setNow] = useState(0)

  useEffect(() => {
    const source = new EventSource('/api/predictions')
    source.addEventListener('state', (e) => {
      setState(JSON.parse((e as MessageEvent).data) as PredictionState)
    })
    return () => source.close()
  }, [])

  // Local ticker so the countdown stays smooth between server pushes.
  useEffect(() => {
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(id)
  }, [])

  const active = useMemo(
    () => state?.assets.find((a) => a.asset === selected) ?? state?.assets[0] ?? null,
    [state, selected],
  )

  const me = useMemo(
    () => active?.players.find((p) => p.username === username) ?? null,
    [active, username],
  )

  const config = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0]
  const multiplier = active?.winMultiplier ?? null
  const stakeValue = Number(stake) || 0
  const overBalance = stakeValue > Number(balances[currency] ?? 0)

  // Estimates off a value the player typed, not off a balance — the same idiom
  // Dice and Limbo use for their "profit on win" readout.
  const profitOnWin =
    multiplier === null ? null : (stakeValue * (multiplier - 1)).toFixed(config.displayDecimals)
  const payoutOnWin =
    multiplier === null ? null : (stakeValue * multiplier).toFixed(config.displayDecimals)

  const remainingMs = active && now > 0 ? Math.max(0, active.phaseEndsAt - now) : null
  const canBet = !!user && !!active && active.phase === 'betting' && !me && !busy

  async function placeBet(direction: Direction) {
    if (!active) return
    setBusy(true)
    try {
      const res = await fetch('/api/predictions/bet', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ asset: active.asset, currency, stake, direction }),
      })
      const data = (await res.json()) as BetResponse
      if (!res.ok) throw new Error(data.error ?? 'Bet failed')
      setBalance(data.currency, data.balance)
      toast.success(
        `${direction === 'up' ? 'UP' : 'DOWN'} on ${active.asset} — pays ${data.potentialPayout} ${data.currency} if you call it right`,
      )
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const tabs: AssetTab[] = state?.assets ?? PLACEHOLDER_ASSETS

  return (
    <div className="flex flex-col-reverse gap-4 lg:flex-row">
      <BetControls
        wager={stake}
        onWagerChange={setStake}
        onBet={() => void placeBet('up')}
        busy={busy}
        betDisabled={!canBet}
        betLabel={betLabel('up', active, me)}
        profitOnWin={profitOnWin}
        footer={
          user ? (
            <Button
              variant="danger"
              size="xl"
              className="w-full"
              disabled={!canBet || overBalance}
              onClick={() => void placeBet('down')}
            >
              {betLabel('down', active, me)}
            </Button>
          ) : null
        }
      >
        <div className="rounded-lg border border-line-soft bg-surface px-3 py-2.5">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-muted">Pays on a correct call</span>
            <span className="tabular text-sm font-semibold text-brand">
              {multiplier === null ? '—' : `${multiplier.toFixed(2)}×`}
            </span>
          </div>
          <p className="tabular mt-1 text-xs text-faint">
            {payoutOnWin === null ? 'Connecting…' : `Returns ${payoutOnWin} ${currency}`}
          </p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-faint">
            An exactly flat close is a tie: your stake comes back in full, it is not a loss.
          </p>
        </div>

        <PositionCard position={me} active={active} remainingMs={remainingMs} />
      </BetControls>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="panel overflow-hidden">
          <div className="flex gap-1 overflow-x-auto border-b border-line-soft bg-surface p-1">
            {tabs.map((tab) => {
              const live = state?.assets.find((a) => a.asset === tab.asset) ?? null
              const isActive = (active?.asset ?? selected) === tab.asset
              return (
                <button
                  key={tab.asset}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setSelected(tab.asset)}
                  className={cn(
                    'flex min-w-28 flex-1 flex-col items-start gap-0.5 rounded-md px-3 py-2 text-left transition-colors',
                    isActive ? 'bg-elevated text-ink shadow-sm' : 'text-muted hover:text-ink',
                  )}
                >
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: live?.color ?? 'var(--color-faint)' }}
                      aria-hidden
                    />
                    {tab.asset}
                  </span>
                  <span
                    className={cn(
                      'tabular text-xs',
                      live == null
                        ? 'text-faint'
                        : live.price > live.openPrice
                          ? 'text-brand'
                          : live.price < live.openPrice
                            ? 'text-danger'
                            : 'text-faint',
                    )}
                  >
                    {live == null ? '—' : formatPrice(live.price)}
                  </span>
                </button>
              )
            })}
          </div>

          <PhaseBar active={active} remainingMs={remainingMs} />

          <div className="p-4 sm:p-5">
            {active == null ? (
              <p className="py-24 text-center text-sm text-faint">Connecting to the round…</p>
            ) : (
              <>
                <PriceChart
                  openPrice={active.openPrice}
                  ticks={active.ticks}
                  steps={active.steps}
                  phase={active.phase}
                  symbol={active.asset}
                />
                {active.phase === 'settled' && active.closePrice !== null && (
                  <SettleBanner active={active} position={me} />
                )}
                {/* Persistent, in-page, not a tooltip. */}
                <p className="mt-4 rounded-lg border border-line-soft bg-surface px-3 py-2 text-[11px] leading-relaxed text-muted">
                  <strong className="font-semibold text-ink">Simulated prices.</strong> This chart is
                  a random walk generated on our own server from the seed committed below. It is not
                  a quote for {active.name} and it tracks no exchange, index or real market anywhere.
                </p>
              </>
            )}
          </div>
        </div>

        {active && (
          <div className="grid gap-4 lg:grid-cols-2">
            <PoolCard active={active} />
            <FairnessCard active={active} />
          </div>
        )}

        {active && active.history.length > 0 && <HistoryCard active={active} />}
      </div>
    </div>
  )
}

function betLabel(direction: Direction, active: AssetState | null, me: PredictionPlayer | null): string {
  const face = direction === 'up' ? '▲ UP' : '▼ DOWN'
  if (me) return me.direction === direction ? `${face} — your call` : 'Bet placed this round'
  if (!active) return 'Connecting…'
  if (active.phase !== 'betting') return 'Betting closed'
  return face
}

function PhaseBar({ active, remainingMs }: { active: AssetState | null; remainingMs: number | null }) {
  const phase = active?.phase ?? null
  const caption =
    phase === 'betting'
      ? 'Locks in'
      : phase === 'locked'
        ? 'Settles in'
        : phase === 'settled'
          ? 'Next round in'
          : ''

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft px-4 py-3">
      <div className="flex items-center gap-1.5">
        {PHASE_STEPS.map((step) => (
          <span
            key={step.phase}
            className={cn(
              'rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide uppercase transition-colors',
              phase === step.phase
                ? step.phase === 'locked'
                  ? 'bg-gold/15 text-gold'
                  : 'bg-brand/15 text-brand'
                : 'bg-elevated text-faint',
            )}
          >
            {step.phase === 'locked' && phase === 'locked' && (
              <Lock className="mr-1 inline size-3 align-[-2px]" aria-hidden />
            )}
            {step.label}
          </span>
        ))}
      </div>

      <div className="flex items-baseline gap-2">
        <span className="text-[11px] text-faint">
          {active ? `Round #${active.roundIndex} · ${caption}` : 'Waiting for the stream'}
        </span>
        <span className="tabular min-w-14 text-right text-lg leading-none font-bold text-ink">
          {remainingMs === null ? '—' : `${(remainingMs / 1000).toFixed(1)}s`}
        </span>
      </div>
    </div>
  )
}

function PositionCard({
  position,
  active,
  remainingMs,
}: {
  position: PredictionPlayer | null
  active: AssetState | null
  remainingMs: number | null
}) {
  if (!position || !active) return null

  const up = position.direction === 'up'
  const result = position.result

  return (
    <div
      className={cn(
        'rounded-lg border p-3',
        result === 'won'
          ? 'border-brand/50 bg-brand/10'
          : result === 'lost'
            ? 'border-danger/50 bg-danger/10'
            : result === 'push'
              ? 'border-gold/50 bg-gold/10'
              : 'border-line bg-surface',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted">Your position</span>
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase',
            up ? 'bg-brand/15 text-brand' : 'bg-danger/15 text-danger',
          )}
        >
          {up ? '▲ Up' : '▼ Down'}
        </span>
      </div>

      <p className="tabular mt-1.5 text-sm font-semibold text-ink">
        {position.stake} {position.currency}
      </p>

      {result === null ? (
        <p className="mt-1 text-xs text-muted">
          {active.phase === 'locked'
            ? remainingMs === null
              ? 'Round running…'
              : `Settles in ${(remainingMs / 1000).toFixed(1)}s`
            : 'Locked in for this round'}
        </p>
      ) : (
        <p
          className={cn(
            'mt-1 text-xs font-semibold',
            result === 'won' ? 'text-brand' : result === 'lost' ? 'text-danger' : 'text-gold',
          )}
        >
          {result === 'won' && `Won — ${position.payout} ${position.currency} paid out`}
          {result === 'lost' && `Lost — ${position.stake} ${position.currency}`}
          {/* A push is a tie. It must never be worded, coloured or grouped as a loss. */}
          {result === 'push' &&
            `Tie — stake refunded, ${position.payout} ${position.currency} returned`}
        </p>
      )}
    </div>
  )
}

function SettleBanner({ active, position }: { active: AssetState; position: PredictionPlayer | null }) {
  const outcome = active.outcome
  const close = active.closePrice ?? active.price
  const tone = outcome === 'up' ? 'brand' : outcome === 'down' ? 'danger' : 'gold'

  return (
    <div
      className={cn(
        'animate-rise mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border px-4 py-3',
        tone === 'brand'
          ? 'border-brand/40 bg-brand/10'
          : tone === 'danger'
            ? 'border-danger/40 bg-danger/10'
            : 'border-gold/40 bg-gold/10',
      )}
    >
      <div>
        <p
          className={cn(
            'text-sm font-bold',
            tone === 'brand' ? 'text-brand' : tone === 'danger' ? 'text-danger' : 'text-gold',
          )}
        >
          {outcome === 'up' && 'Closed UP'}
          {outcome === 'down' && 'Closed DOWN'}
          {outcome === 'flat' && 'Flat close — tie'}
        </p>
        <p className="tabular mt-0.5 text-xs text-muted">
          {formatPrice(active.openPrice)} → {formatPrice(close)} ({formatMove(close, active.openPrice)})
        </p>
      </div>

      <p className="text-xs font-medium text-muted">
        {outcome === 'flat'
          ? 'Closed exactly at the open price, so every stake was refunded in full.'
          : position == null
            ? 'You sat this round out.'
            : position.result === 'won'
              ? `You called it — ${position.payout} ${position.currency} paid out.`
              : position.result === 'push'
                ? 'Tie — your stake was refunded.'
                : 'You called the other way this round.'}
      </p>
    </div>
  )
}

/** The pool totals arrive pre-formatted ("$1,250.00"); this reads the width only. */
function poolWidth(value: string): number {
  return Number(value.replace(/[^0-9.]/g, '')) || 0
}

function PoolCard({ active }: { active: AssetState }) {
  const up = poolWidth(active.pool.up)
  const down = poolWidth(active.pool.down)
  const total = up + down
  // Presentation-only percentages off already-formatted USD totals; no balance
  // is derived from this.
  const upShare = total > 0 ? (up / total) * 100 : 50

  return (
    <div className="panel p-4">
      <h2 className="text-sm font-semibold">This round&rsquo;s calls</h2>
      <p className="mt-0.5 text-xs text-faint">
        Everyone plays the same path — the pool does not move the odds.
      </p>

      <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-elevated">
        <div className="bg-brand" style={{ width: `${upShare}%` }} aria-hidden />
        <div className="bg-danger" style={{ width: `${100 - upShare}%` }} aria-hidden />
      </div>

      <div className="mt-2 flex justify-between text-xs">
        <span className="text-brand">
          ▲ <span className="tabular">{active.pool.up}</span>{' '}
          <span className="text-faint">
            ({active.pool.upCount} {active.pool.upCount === 1 ? 'call' : 'calls'})
          </span>
        </span>
        <span className="text-danger">
          <span className="text-faint">
            ({active.pool.downCount} {active.pool.downCount === 1 ? 'call' : 'calls'})
          </span>{' '}
          <span className="tabular">{active.pool.down}</span> ▼
        </span>
      </div>
    </div>
  )
}

function FairnessCard({ active }: { active: AssetState }) {
  return (
    <div className="panel p-4">
      <h2 className="flex items-center gap-1.5 text-sm font-semibold">
        <ShieldCheck className="size-4 text-brand" aria-hidden /> Committed in advance
      </h2>
      <p className="mt-0.5 text-xs leading-relaxed text-faint">
        The seed behind this round&rsquo;s path was hashed and published before betting opened, then
        revealed once the round settled.
      </p>

      <dl className="mt-3 space-y-2">
        <div>
          <dt className="text-[11px] font-medium text-muted">sha256(server seed) · published first</dt>
          <dd className="mt-0.5 font-mono text-[11px] break-all text-ink">
            {active.hash.slice(0, 32)}…
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-medium text-muted">Server seed</dt>
          <dd className="mt-0.5 font-mono text-[11px] break-all">
            {active.serverSeed ? (
              <span className="text-brand">{active.serverSeed.slice(0, 32)}…</span>
            ) : (
              <span className="text-faint">Sealed until this round settles</span>
            )}
          </dd>
        </div>
      </dl>
    </div>
  )
}

function HistoryCard({ active }: { active: AssetState }) {
  return (
    <div className="panel overflow-hidden">
      <header className="border-b border-line-soft px-4 py-3">
        <h2 className="text-sm font-semibold">
          Recent {active.asset} rounds{' '}
          <span className="ml-1 text-xs font-normal text-faint">seed revealed for each</span>
        </h2>
      </header>

      <div className="max-h-64 overflow-y-auto">
        <table className="w-full text-sm">
          <tbody>
            {active.history.map((round) => (
              <tr key={round.roundIndex} className="border-t border-line-soft/60 first:border-0">
                <td className="px-4 py-2.5 text-xs text-faint">#{round.roundIndex}</td>
                <td className="px-4 py-2.5">
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase',
                      round.outcome === 'up'
                        ? 'bg-brand/15 text-brand'
                        : round.outcome === 'down'
                          ? 'bg-danger/15 text-danger'
                          : 'bg-gold/15 text-gold',
                    )}
                  >
                    {round.outcome === 'up' ? '▲ Up' : round.outcome === 'down' ? '▼ Down' : 'Tie'}
                  </span>
                </td>
                <td className="tabular hidden px-4 py-2.5 text-right text-xs text-muted sm:table-cell">
                  {formatPrice(round.openPrice)} → {formatPrice(round.closePrice)}
                </td>
                <td
                  className={cn(
                    'tabular px-4 py-2.5 text-right text-xs font-medium',
                    round.outcome === 'up'
                      ? 'text-brand'
                      : round.outcome === 'down'
                        ? 'text-danger'
                        : 'text-gold',
                  )}
                >
                  {formatMove(round.closePrice, round.openPrice)}
                </td>
                <td className="hidden px-4 py-2.5 text-right font-mono text-[10px] text-faint md:table-cell">
                  seed {round.serverSeed.slice(0, 12)}…
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
