'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, ChevronDown, Receipt, X } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { CURRENCIES, fromMinor, toMinor } from '@/lib/currencies'
import { combinedOdds, useBetslip, type SlipLeg } from '@/store/betslip'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { cn } from '@/lib/utils'

/* -------------------------------------------------------------------------- */
/*  Money                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Same 1e-6 integer scaling `payoutFor` uses in src/lib/sports-engine.ts.
 *
 * The stake is parsed straight to BigInt minor units and the price is scaled to
 * an integer before it multiplies anything, so no balance ever passes through a
 * float. The number shown here is therefore the number the server computes.
 */
const ODDS_SCALE = 1_000_000n

function payoutFor(stakeMinor: bigint, odds: number): bigint {
  if (!Number.isFinite(odds) || odds <= 0) return 0n
  return (stakeMinor * BigInt(Math.round(odds * Number(ODDS_SCALE)))) / ODDS_SCALE
}

/** Minor units, or null when the box holds something that is not an amount. */
function parseStake(stake: string): bigint | null {
  const text = stake.trim()
  // Exactly what POST /api/sports/bet accepts — reject here rather than round-trip.
  if (!/^\d+(\.\d+)?$/.test(text)) return null
  try {
    const minor = toMinor(text)
    return minor > 0n ? minor : null
  } catch {
    return null
  }
}

interface PlacedResponse {
  bet: {
    betId: string
    currency: string
    stake: string
    combinedOdds: number
    potentialPayout: string
  }
  balance: string
  error?: string
}

const QUICK = [
  { label: '½', apply: (n: number) => n / 2 },
  { label: '2×', apply: (n: number) => n * 2 },
]

const SWAP_NOTICE_MS = 9_000

/* -------------------------------------------------------------------------- */
/*  Slip                                                                       */
/* -------------------------------------------------------------------------- */

export function BetSlip() {
  const legs = useBetslip((s) => s.legs)
  const swap = useBetslip((s) => s.swap)
  const remove = useBetslip((s) => s.remove)
  const clear = useBetslip((s) => s.clear)
  const dismissSwap = useBetslip((s) => s.dismissSwap)

  const user = useSession((s) => s.user)
  const currency = useSession((s) => s.currency)
  const balances = useSession((s) => s.balances)
  const setBalance = useSession((s) => s.setBalance)
  const openAuth = useSession((s) => s.openAuth)

  const [stake, setStake] = useState('1')
  const [busy, setBusy] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)

  const config = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0]
  const odds = useMemo(() => combinedOdds(legs), [legs])
  const isAcca = legs.length > 1

  const stakeMinor = parseStake(stake)
  const balanceMinor = useMemo(() => {
    try {
      return toMinor(balances[currency] ?? '0')
    } catch {
      return 0n
    }
  }, [balances, currency])

  const overBalance = stakeMinor !== null && stakeMinor > balanceMinor
  const potentialReturn = stakeMinor === null ? null : fromMinor(payoutFor(stakeMinor, odds), currency)

  // The swap banner is a notice, not a dialog: it clears itself.
  useEffect(() => {
    if (!swap) return
    const id = setTimeout(() => dismissSwap(), SWAP_NOTICE_MS)
    return () => clearTimeout(id)
  }, [swap, dismissSwap])

  // An empty slip has no sheet to show.
  useEffect(() => {
    if (legs.length === 0) setSheetOpen(false)
  }, [legs.length])

  function adjust(fn: (n: number) => number) {
    const current = Number(stake) || 0
    const next = Math.max(0, fn(current))
    setStake(String(Number(next.toFixed(config.displayDecimals))))
  }

  async function place() {
    if (busy || legs.length === 0 || stakeMinor === null) return
    setBusy(true)
    try {
      const res = await fetch('/api/sports/bet', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          currency,
          stake: stake.trim(),
          selectionIds: legs.map((leg) => leg.selectionId),
        }),
      })
      const data = (await res.json()) as PlacedResponse
      if (!res.ok) throw new Error(data.error ?? 'Bet failed')

      // Balance strings come back from the server already formatted — displayed,
      // never recomputed.
      setBalance(data.bet.currency, data.balance)
      toast.success(
        `${isAcca ? `${legs.length}-leg acca` : 'Single'} placed at ${data.bet.combinedOdds.toFixed(2)}× · returns ${data.bet.potentialPayout} ${data.bet.currency} if it lands`,
      )
      clear()
      setSheetOpen(false)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  /*
   * One element tree, rendered into two shells: a sticky rail on desktop and a
   * bottom sheet on mobile. Both read the same store, so a selection made on
   * either shows up in both.
   */
  const body = (
    <div className="flex flex-col gap-4 p-4">
      {swap && (
        <div
          key={swap.seq}
          className="animate-rise flex items-start gap-2 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-[11px] leading-relaxed text-gold"
        >
          <ArrowLeftRight className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <p className="min-w-0 flex-1">
            <span className="font-semibold">{swap.fixture}</span> — {swap.from} swapped for{' '}
            {swap.to}. Two outcomes of one match cannot be combined.
          </p>
          <button
            type="button"
            onClick={dismissSwap}
            aria-label="Dismiss swap notice"
            className="shrink-0 rounded p-0.5 transition-colors hover:bg-gold/20"
          >
            <X className="size-3" aria-hidden />
          </button>
        </div>
      )}

      {legs.length === 0 ? (
        <div className="py-8 text-center">
          <Receipt className="mx-auto mb-3 size-8 text-faint" aria-hidden />
          <p className="text-sm font-medium">Your slip is empty</p>
          <p className="mx-auto mt-1 max-w-[15rem] text-xs leading-relaxed text-muted">
            Tap any price on the board to add a selection. Add a second match to turn it into an
            accumulator.
          </p>
        </div>
      ) : (
        <>
          <ul className="-mx-1 max-h-[42vh] space-y-2 overflow-y-auto px-1">
            {legs.map((leg) => (
              <LegRow
                key={leg.selectionId}
                leg={leg}
                highlighted={swap?.eventId === leg.eventId}
                onRemove={() => remove(leg.selectionId)}
              />
            ))}
          </ul>

          <dl className="space-y-1.5 border-t border-line-soft pt-3 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-muted">{isAcca ? `${legs.length} legs combined` : 'Single'}</dt>
              <dd className="tabular text-sm font-bold text-brand">{odds.toFixed(2)}×</dd>
            </div>
          </dl>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted">
              <span>Stake</span>
              <span className="tabular text-faint">
                {balances[currency] ?? '0'} {currency}
              </span>
            </div>
            <div
              className={cn(
                'flex items-center gap-1 rounded-lg border bg-surface pr-1 pl-3 transition-colors focus-within:border-brand/60',
                overBalance ? 'border-danger/60' : 'border-line',
              )}
            >
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={stake}
                onChange={(e) => setStake(e.target.value)}
                aria-label={`Stake in ${currency}`}
                className="tabular no-spin h-10 w-full min-w-0 bg-transparent text-sm outline-none"
              />
              <span className="shrink-0 font-bold" style={{ color: config.color }}>
                {config.symbol}
              </span>
              {QUICK.map((quick) => (
                <button
                  key={quick.label}
                  type="button"
                  onClick={() => adjust(quick.apply)}
                  className="h-7 shrink-0 rounded-md bg-elevated px-2 text-xs font-semibold text-muted transition-colors hover:bg-line hover:text-ink"
                >
                  {quick.label}
                </button>
              ))}
            </div>
            {overBalance && <p className="mt-1 text-xs text-danger">Not enough {currency}</p>}
            {stake.trim() !== '' && stakeMinor === null && (
              <p className="mt-1 text-xs text-danger">Enter a stake amount</p>
            )}
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-muted">Potential return</p>
            <div className="flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-2.5">
              <span className="tabular text-sm text-brand">{potentialReturn ?? '—'}</span>
              <span className="font-bold" style={{ color: config.color }}>
                {config.symbol}
              </span>
            </div>
          </div>

          {user ? (
            <Button
              size="lg"
              onClick={() => void place()}
              loading={busy}
              disabled={stakeMinor === null || overBalance}
              className="w-full"
            >
              {isAcca ? `Place ${legs.length}-leg acca` : 'Place bet'}
            </Button>
          ) : (
            <Button size="lg" onClick={() => openAuth('login')} className="w-full">
              Sign in to bet
            </Button>
          )}
        </>
      )}
    </div>
  )

  const header = (
    <div className="flex items-center gap-2 border-b border-line-soft px-4 py-3">
      <h2 className="text-sm font-semibold">Bet Slip</h2>
      {isAcca && <Badge tone="gold">Acca</Badge>}
      <span className="tabular ml-auto rounded-full bg-elevated px-2 py-0.5 text-[11px] font-semibold text-muted">
        {legs.length}
      </span>
      {legs.length > 0 && (
        <button
          type="button"
          onClick={clear}
          className="rounded px-1.5 py-0.5 text-xs font-medium text-faint transition-colors hover:text-danger"
        >
          Clear
        </button>
      )}
    </div>
  )

  return (
    <>
      {/* Desktop: a rail that follows the board, clear of the sticky top bar. */}
      <aside className="hidden lg:block">
        <div className="panel sticky top-[4.5rem] overflow-hidden">
          {header}
          {body}
        </div>
      </aside>

      {/* Mobile: a bottom sheet that only exists once something is on the slip. */}
      {legs.length > 0 && (
        <div className="lg:hidden">
          {sheetOpen && (
            <div
              className="fixed inset-0 z-30 bg-black/60"
              onClick={() => setSheetOpen(false)}
              aria-hidden
            />
          )}

          <div
            className={cn(
              'fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel',
              sheetOpen && 'rounded-t-2xl shadow-2xl',
            )}
          >
            {sheetOpen ? (
              <>
                <div className="flex items-center gap-2 border-b border-line-soft px-4 py-3">
                  <h2 className="text-sm font-semibold">Bet Slip</h2>
                  {isAcca && <Badge tone="gold">Acca</Badge>}
                  <button
                    type="button"
                    onClick={clear}
                    className="ml-auto rounded px-1.5 py-0.5 text-xs font-medium text-faint transition-colors hover:text-danger"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setSheetOpen(false)}
                    aria-label="Close bet slip"
                    className="rounded p-1 text-muted transition-colors hover:bg-elevated hover:text-ink"
                  >
                    <ChevronDown className="size-4" aria-hidden />
                  </button>
                </div>
                <div className="max-h-[80vh] overflow-y-auto">{body}</div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left"
              >
                <span className="tabular flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
                  {legs.length}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {isAcca ? `${legs.length}-leg accumulator` : legs[0].label}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {isAcca ? 'Tap to review and stake' : legs[0].fixture}
                  </span>
                </span>
                <span className="tabular shrink-0 text-sm font-bold text-brand">
                  {odds.toFixed(2)}×
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </>
  )
}

/* -------------------------------------------------------------------------- */
/*  Leg                                                                        */
/* -------------------------------------------------------------------------- */

function LegRow({
  leg,
  highlighted,
  onRemove,
}: {
  leg: SlipLeg
  /** The leg that just replaced another from this event — worth a beat of attention. */
  highlighted: boolean
  onRemove: () => void
}) {
  return (
    <li
      className={cn(
        'animate-rise flex items-start gap-2 rounded-lg border bg-surface p-2.5',
        highlighted ? 'border-gold/50' : 'border-line-soft',
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{leg.label}</p>
        <p className="truncate text-[11px] text-muted">{leg.market}</p>
        <p className="truncate text-[11px] text-faint">{leg.fixture}</p>
      </div>
      <span className="tabular shrink-0 text-sm font-bold">{leg.odds.toFixed(2)}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${leg.label} from slip`}
        className="-mr-1 shrink-0 rounded p-1 text-faint transition-colors hover:bg-elevated hover:text-danger"
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </li>
  )
}
