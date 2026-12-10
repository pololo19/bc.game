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
        <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0C2442] p-4 shadow-[0_12px_32px_rgba(0,0,0,0.28)] sm:p-5">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-[#00bae6]/15 blur-3xl"
          />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="relative flex size-2.5" aria-hidden>
                  {salesOpen && (
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#0dfde4] opacity-75" />
                  )}
                  <span
                    className={cn(
                      'relative inline-flex size-2.5 rounded-full',
                      salesOpen ? 'bg-[#0dfde4]' : 'bg-gold',
                    )}
                  />
                </span>
                <h2 className="tabular text-lg font-extrabold text-white">Draw #{draw.drawIndex}</h2>
                <Badge tone={salesOpen ? 'brand' : 'gold'}>
                  {salesOpen ? 'Live Sales' : 'Drawing'}
                </Badge>
              </div>
              <p className="mt-1.5 text-xs text-[#98A7B5]">
                {`Pick ${pickCount} of ${poolSize} · every ${Math.round(state.intervalMs / 60000)} min · `}
                <span className="font-semibold text-white">
                  {draw.ticketCount} ticket{draw.ticketCount === 1 ? '' : 's'} in pool
                </span>
              </p>
            </div>

            <div className="rounded-xl border border-[#00bae6]/25 bg-[#071528]/90 px-4 py-2.5 text-right shadow-inner">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#98A7B5]">
                {salesOpen ? 'Draw closes in' : 'Making the draw'}
              </p>
              <p
                className={cn(
                  'tabular text-3xl leading-tight font-black tracking-tight sm:text-4xl',
                  salesOpen ? 'text-[#0dfde4] drop-shadow-[0_0_12px_rgba(13,253,228,0.35)]' : 'text-gold',
                )}
              >
                {remaining === null ? '--:--' : formatCountdown(remaining)}
              </p>
            </div>
          </div>

          {/* ---- Commitment ------------------------------------------------ */}
          <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-[#08172b]/80 px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="size-4 shrink-0 text-[#0dfde4]" aria-hidden />
              <span className="text-xs font-bold text-white">Fairness Seed Hash</span>
              <code className="rounded bg-white/5 px-2 py-0.5 font-mono text-xs text-[#98A7B5]" title={draw.hash}>
                {truncateHash(draw.hash)}
              </code>
              <button
                type="button"
                onClick={() => void copyHash()}
                aria-label="Copy the full commitment hash"
                className="rounded-md p-1 text-[#98A7B5] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <Copy className="size-3.5" aria-hidden />
              </button>
            </div>
            <span className="text-[11px] text-[#64748b]">Locked before first ticket · revealed on draw</span>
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
        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#0C2442] shadow-[0_10px_28px_rgba(0,0,0,0.25)]">
          <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/5 px-5 py-4">
            <h2 className="text-base font-bold text-white">Prize Tiers</h2>
            <p className="text-xs text-[#98A7B5]">
              {`Return to player `}
              <span className="tabular font-bold text-[#0dfde4]">
                {(state.rtp * 100).toFixed(2)}%
              </span>
            </p>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/5 text-left text-xs font-semibold text-[#0DFDE4]">
                  <th className="px-5 py-3">Drops matched</th>
                  <th className="px-5 py-3 text-right">Multiplier</th>
                  <th className="px-5 py-3 text-right">Odds per ticket</th>
                </tr>
              </thead>
              <tbody>
                {state.paytable.map((tier, idx) => {
                  const jackpot = idx === 0
                  return (
                    <tr
                      key={tier.matched}
                      className={cn(
                        'border-b border-white/5 last:border-0',
                        jackpot && 'bg-[#00bae6]/10',
                      )}
                    >
                      <td className="px-5 py-3">
                        <span className="tabular font-bold text-white">{tier.matched}</span>
                        <span className="text-[#98A7B5]">{` of ${state.pickCount}`}</span>
                        {jackpot && (
                          <span className="ml-2 rounded-full border border-[#fcd34d]/35 bg-[#fcd34d]/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#fcd34d]">
                            Jackpot
                          </span>
                        )}
                      </td>
                      <td
                        className={cn(
                          'tabular px-5 py-3 text-right font-extrabold',
                          jackpot ? 'bz-text text-base' : 'text-[#7ce6ff]',
                        )}
                      >
                        {formatMultiplier(tier.multiplier)}
                      </td>
                      <td className="tabular px-5 py-3 text-right text-[#98A7B5]">
                        1 in {formatOdds(tier.oneIn)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="px-5 pt-3 pb-4 text-xs leading-relaxed text-[#64748b]">
            Multipliers apply to the ticket price. Matching fewer than the lowest tier pays nothing;
            across every outcome the table returns {(state.rtp * 100).toFixed(2)}% of stakes.
          </p>
        </section>

        <DrawHistory draws={state.results} />
      </div>

      {/* ---- Buy panel ---------------------------------------------------- */}
      <aside className="w-full lg:w-80 lg:shrink-0">
        <div className="relative overflow-hidden rounded-2xl border border-[#00bae6]/25 bg-gradient-to-b from-[#0e2849] to-[#091930] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.35)] lg:sticky lg:top-4">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0dfde4]">
                Your Ticket Slip
              </span>
              <span className="tabular text-xs text-[#98A7B5]">
                Bal: <strong className="text-white">{balances[currency] ?? '0'}</strong> {currency}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#071528]/90 px-3.5 py-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#98A7B5]">
                  Ticket Price
                </p>
                <span className="tabular text-base font-extrabold text-white">
                  {trimAmount(draw.ticketPrice)} {currency}
                </span>
              </div>
              <span className="text-lg font-black" style={{ color: config.color }}>
                {config.symbol}
              </span>
            </div>

            <div className="border-y border-dashed border-white/15 py-4">
              <p className="mb-2.5 text-xs font-semibold text-[#98A7B5]">Selected Drops</p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {Array.from({ length: pickCount }, (_, i) =>
                  i < picks.length ? (
                    <NumberChip key={picks[i]} value={picks[i]} />
                  ) : (
                    <span
                      key={`slot-${i}`}
                      aria-hidden
                      className="size-8 shrink-0 -rotate-45 rounded-b-full rounded-tl-full rounded-tr-none border border-dashed border-white/20 bg-[#071528]/70"
                    />
                  ),
                )}
              </div>
            </div>

            {user ? (
              <Button
                size="xl"
                className="bz-play w-full rounded-xl font-bold text-white shadow-[0_8px_24px_rgba(0,186,230,0.3)] hover:brightness-110"
                onClick={() => void buy()}
                loading={buying}
                disabled={!complete || !salesOpen || !canAfford}
              >
                <Ticket className="size-4" aria-hidden />
                Buy Ticket
              </Button>
            ) : (
              <Button
                size="xl"
                className="bz-play w-full rounded-xl font-bold text-white"
                onClick={() => openAuth('login')}
              >
                Sign in to play
              </Button>
            )}

            <p className="min-h-4 text-center text-xs text-[#98A7B5]">
              {!salesOpen
                ? 'Sales are closed while this draw is made.'
                : !complete
                  ? `Choose ${pickCount - picks.length} more drop${pickCount - picks.length === 1 ? '' : 's'}.`
                  : user && !canAfford
                    ? `Not enough ${currency}.`
                    : 'Drops are locked in the moment you buy.'}
            </p>

            <div className="border-t border-white/10 pt-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="text-[#98A7B5]">Your tickets in Draw #{draw.drawIndex}</span>
                <span className="tabular font-bold text-white">{myTickets.length}</span>
              </div>
              <ul className="space-y-2 pt-1">
                {myTickets.map((ticket) => (
                  <li key={ticket.id} className="flex flex-wrap gap-2">
                    {ticket.numbers.map((value) => (
                      <NumberChip key={value} value={value} tone="muted" className="size-7" />
                    ))}
                  </li>
                ))}
              </ul>
              <Link
                href="/lottery/tickets"
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0dfde4] hover:underline"
              >
                All my tickets
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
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
