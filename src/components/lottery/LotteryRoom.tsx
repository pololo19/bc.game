'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Copy, ShieldCheck, Ticket } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { NumberPicker } from '@/components/lottery/NumberPicker'
import { DrawHistory, NumberChip, truncateHash, type LotteryDraw } from '@/components/lottery/DrawHistory'
import type { LotteryTicket } from '@/components/lottery/TicketList'
import { CURRENCIES } from '@/lib/currencies'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { cn } from '@/lib/utils'

/** One paying tier of the prize table, straight from `lotteryTiers()`. */
interface LotteryTier {
  matched: number
  multiplier: number
  probability: number
  oneIn: number
}

/** The whole `/api/lottery` payload. */
interface LotteryState {
  draw: LotteryDraw
  results: LotteryDraw[]
  tickets: LotteryTicket[]
  paytable: LotteryTier[]
  rtp: number
  poolSize: number
  pickCount: number
  intervalMs: number
  serverTime: number
}

interface BuyResponse {
  ticket: LotteryTicket
  draw: LotteryDraw
  balance: string
  error?: string
}

/** Keeps the sold counter and the open draw fresh without a socket. */
const POLL_MS = 15_000

export function LotteryRoom() {
  const user = useSession((s) => s.user)
  const currency = useSession((s) => s.currency)
  const balances = useSession((s) => s.balances)
  const setBalance = useSession((s) => s.setBalance)
  const openAuth = useSession((s) => s.openAuth)

  const [state, setState] = useState<LotteryState | null>(null)
  const [loading, setLoading] = useState(true)
  const [picks, setPicks] = useState<number[]>([])
  const [buying, setBuying] = useState(false)
  const [remaining, setRemaining] = useState<number | null>(null)
  /** server clock − browser clock, so a skewed laptop doesn't skew the countdown. */
  const [skew, setSkew] = useState(0)
  const settledDraw = useRef<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/lottery', { cache: 'no-store' })
      const data = (await res.json()) as LotteryState & { error?: string }
      if (!res.ok) throw new Error(data.error ?? 'Could not load the lottery')
      setState(data)
      setSkew(data.serverTime - Date.now())
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    const id = setInterval(() => void load(), POLL_MS)
    return () => clearInterval(id)
  }, [load])

  // Countdown lives entirely in an effect — render never touches the clock.
  const drawsAt = state?.draw.drawsAt ?? null
  useEffect(() => {
    if (drawsAt === null) return
    const tick = () => setRemaining(Math.max(0, drawsAt - (Date.now() + skew)))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [drawsAt, skew])

  // The draw is made lazily by the API, so ask for it a beat after it comes due.
  const drawId = state?.draw.id ?? null
  useEffect(() => {
    if (remaining === null || remaining > 0 || drawId === null) return
    if (settledDraw.current === drawId) return
    settledDraw.current = drawId
    const id = setTimeout(() => void load(), 2500)
    return () => clearTimeout(id)
  }, [remaining, drawId, load])

  if (loading && !state) return <RoomSkeleton />
  if (!state) {
    return (
      <div className="panel p-10 text-center">
        <p className="mb-4 text-sm text-muted">The lottery could not be loaded.</p>
        <Button onClick={() => void load()}>Try again</Button>
      </div>
    )
  }

  const { draw, pickCount, poolSize } = state
  const salesOpen = remaining === null || remaining > 0
  const complete = picks.length === pickCount
  const config = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0]
  // A ticket costs one whole unit of whichever currency you buy in, so the draw's
  // price string compares directly against the selected balance. Comparison only —
  // every amount on screen is a string the API formatted, never arithmetic output.
  const canAfford = Number(balances[currency] ?? 0) >= Number(draw.ticketPrice)
  const myTickets = state.tickets.filter((t) => t.drawId === draw.id)

  async function buy() {
    if (!user) return openAuth('login')
    if (!complete) {
      toast.error(`Pick ${pickCount} numbers first`)
      return
    }
    setBuying(true)
    try {
      const res = await fetch('/api/lottery/ticket', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ currency, numbers: picks }),
      })
      const data = (await res.json()) as BuyResponse
      if (!res.ok) throw new Error(data.error ?? 'Could not buy that ticket')
      setBalance(currency, data.balance)
      toast.success(`Ticket in draw #${data.ticket.drawIndex}: ${data.ticket.numbers.join(' · ')}`)
      void load()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBuying(false)
    }
  }

  async function copyHash() {
    try {
      await navigator.clipboard.writeText(draw.hash)
      toast.success('Commitment hash copied')
    } catch {
      toast.error('Could not copy the hash')
    }
  }

  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      <div className="min-w-0 flex-1 space-y-4">
        {/* ---- Draw on sale ------------------------------------------------ */}
        <section className="panel p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="tabular text-sm font-semibold">Draw #{draw.drawIndex}</h2>
                <Badge tone={salesOpen ? 'brand' : 'gold'}>
                  {salesOpen ? 'Selling' : 'Drawing'}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-muted">
                {`Pick ${pickCount} of ${poolSize} · a draw every ${Math.round(state.intervalMs / 60000)} min · ${draw.ticketCount} ticket${draw.ticketCount === 1 ? '' : 's'} sold`}
              </p>
            </div>

            <div className="text-right">
              <p className="text-xs font-medium text-muted">
                {salesOpen ? 'Sales close in' : 'Making the draw'}
              </p>
              <p
                className={cn(
                  'tabular text-4xl leading-tight font-black',
                  salesOpen ? 'text-ink' : 'text-gold',
                )}
              >
                {remaining === null ? '--:--' : formatCountdown(remaining)}
              </p>
            </div>
          </div>

          {/* ---- Commitment ------------------------------------------------ */}
          <div className="mt-4 rounded-xl border border-line-soft bg-surface p-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <ShieldCheck className="size-4 shrink-0 text-brand" aria-hidden />
              <span className="text-xs font-semibold">Commitment</span>
              <code className="font-mono text-xs text-muted" title={draw.hash}>
                {truncateHash(draw.hash)}
              </code>
              <button
                type="button"
                onClick={() => void copyHash()}
                aria-label="Copy the full commitment hash"
                className="rounded-md p-1 text-faint transition-colors hover:bg-elevated hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <Copy className="size-3.5" aria-hidden />
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              The winning numbers are derived from a server seed that was hashed and published
              before a single ticket was sold, so the result was fixed before anyone bought in — the
              seed itself is revealed with the result for anyone to recheck.
            </p>
          </div>
        </section>

        <NumberPicker
          poolSize={poolSize}
          pickCount={pickCount}
          selected={picks}
          onChange={setPicks}
          disabled={!salesOpen}
        />

        {/* ---- Prize table ------------------------------------------------- */}
        <section className="panel overflow-hidden">
          <header className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4 pb-3">
            <h2 className="text-sm font-semibold">Prizes</h2>
            <p className="text-xs text-muted">
              {`Return to player `}
              <span className="tabular font-semibold text-brand">
                {(state.rtp * 100).toFixed(2)}%
              </span>
            </p>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line-soft text-left text-xs text-faint">
                  <th className="px-4 py-2.5 font-medium">Numbers matched</th>
                  <th className="px-4 py-2.5 text-right font-medium">Pays</th>
                  <th className="px-4 py-2.5 text-right font-medium">Odds per ticket</th>
                </tr>
              </thead>
              <tbody>
                {state.paytable.map((tier) => (
                  <tr key={tier.matched} className="border-b border-line-soft/60 last:border-0">
                    <td className="px-4 py-2.5">
                      <span className="tabular font-semibold">{tier.matched}</span>
                      <span className="text-muted">{` of ${state.pickCount}`}</span>
                    </td>
                    <td className="tabular px-4 py-2.5 text-right font-semibold text-brand">
                      {formatMultiplier(tier.multiplier)}
                    </td>
                    <td className="tabular px-4 py-2.5 text-right text-muted">
                      1 in {formatOdds(tier.oneIn)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-4 pt-3 pb-4 text-xs leading-relaxed text-faint">
            Multipliers apply to the ticket price. Matching fewer than the lowest tier pays nothing;
            across every outcome the table returns {(state.rtp * 100).toFixed(2)}% of stakes.
          </p>
        </section>

        <DrawHistory draws={state.results} />
      </div>

      {/* ---- Buy panel ---------------------------------------------------- */}
      <aside className="w-full lg:w-80 lg:shrink-0">
        <div className="panel flex flex-col gap-4 p-4 lg:sticky lg:top-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted">
              <span>Ticket price</span>
              <span className="tabular text-faint">
                {balances[currency] ?? '0'} {currency}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-2.5">
              <span className="tabular text-sm">
                {trimAmount(draw.ticketPrice)} {currency}
              </span>
              <span className="font-bold" style={{ color: config.color }}>
                {config.symbol}
              </span>
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-muted">Your numbers</p>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: pickCount }, (_, i) =>
                i < picks.length ? (
                  <NumberChip key={picks[i]} value={picks[i]} />
                ) : (
                  <span
                    key={`slot-${i}`}
                    aria-hidden
                    className="size-8 shrink-0 rounded-full border border-dashed border-line"
                  />
                ),
              )}
            </div>
          </div>

          {user ? (
            <Button
              size="xl"
              className="w-full"
              onClick={() => void buy()}
              loading={buying}
              disabled={!complete || !salesOpen || !canAfford}
            >
              <Ticket className="size-4" aria-hidden />
              Buy ticket
            </Button>
          ) : (
            <Button size="xl" className="w-full" onClick={() => openAuth('login')}>
              Sign in to play
            </Button>
          )}

          <p className="min-h-4 text-center text-xs text-muted">
            {!salesOpen
              ? 'Sales are closed while this draw is made.'
              : !complete
                ? `Choose ${pickCount - picks.length} more number${pickCount - picks.length === 1 ? '' : 's'}.`
                : user && !canAfford
                  ? `Not enough ${currency}.`
                  : 'Numbers are locked in the moment you buy.'}
          </p>

          <div className="border-t border-line-soft pt-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="text-muted">Your tickets in this draw</span>
              <span className="tabular font-semibold">{myTickets.length}</span>
            </div>
            <ul className="space-y-1.5">
              {myTickets.map((ticket) => (
                <li key={ticket.id} className="flex flex-wrap gap-1">
                  {ticket.numbers.map((value) => (
                    <NumberChip key={value} value={value} tone="muted" className="size-7" />
                  ))}
                </li>
              ))}
            </ul>
            <Link
              href="/lottery/tickets"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
            >
              All my tickets
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </div>
      </aside>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Formatting helpers — string work only, no arithmetic on money.             */
/* -------------------------------------------------------------------------- */

function formatCountdown(ms: number): string {
  const total = Math.floor(ms / 1000)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

/** 2 → "2x", 56435.68 → "56,435.68x". Keeps the jackpot's cents. */
function formatMultiplier(value: number): string {
  return `${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}x`
}

function formatOdds(oneIn: number): string {
  return oneIn >= 100
    ? Math.round(oneIn).toLocaleString('en-US')
    : oneIn.toLocaleString('en-US', { maximumFractionDigits: 1 })
}

/** "1.00000000" → "1". Pure string trimming: the API's digits, just shorter. */
function trimAmount(value: string): string {
  if (!value.includes('.')) return value
  return value.replace(/0+$/, '').replace(/\.$/, '')
}

function RoomSkeleton() {
  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      <div className="min-w-0 flex-1 space-y-4">
        <div className="panel h-32 animate-pulse" />
        <div className="panel h-80 animate-pulse" />
      </div>
      <div className="panel h-72 w-full animate-pulse lg:w-80 lg:shrink-0" />
    </div>
  )
}
