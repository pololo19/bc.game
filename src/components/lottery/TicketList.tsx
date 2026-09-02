'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import {
  NumberChip,
  formatAgo,
  useClock,
  type LotteryDraw,
} from '@/components/lottery/DrawHistory'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { cn } from '@/lib/utils'

/**
 * Shape of a ticket as `/api/lottery` serialises it (`LotteryTicketView`).
 * Declared here — `@/lib/lottery-engine` is `server-only` and cannot be pulled
 * into a client bundle, so the response is the contract.
 */
export interface LotteryTicket {
  id: string
  drawId: string
  drawIndex: number
  numbers: number[]
  currency: string
  /** Pre-formatted by the API. Displayed verbatim; never re-derived here. */
  price: string
  matched: number
  multiplier: number
  payout: string
  settled: boolean
  createdAt: number
}

interface TicketsResponse {
  tickets: LotteryTicket[]
  results: LotteryDraw[]
  draw: LotteryDraw
  pickCount: number
  error?: string
}

export function TicketList() {
  const user = useSession((s) => s.user)
  const openAuth = useSession((s) => s.openAuth)
  const now = useClock()

  const [tickets, setTickets] = useState<LotteryTicket[]>([])
  const [draws, setDraws] = useState<LotteryDraw[]>([])
  const [pickCount, setPickCount] = useState(5)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!user) {
      setLoading(false)
      return
    }
    try {
      // The lottery endpoint already scopes `tickets` to the signed-in user.
      const res = await fetch('/api/lottery', { cache: 'no-store' })
      const data = (await res.json()) as TicketsResponse
      if (!res.ok) throw new Error(data.error ?? 'Could not load your tickets')
      setTickets(data.tickets)
      setDraws([data.draw, ...data.results])
      setPickCount(data.pickCount)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    void load()
  }, [load])

  if (!user) {
    return (
      <div className="panel p-10 text-center">
        <p className="mb-4 text-sm text-muted">Sign in to see the tickets you have bought.</p>
        <Button onClick={() => openAuth('login')}>Sign in</Button>
      </div>
    )
  }

  if (loading) return <div className="panel h-64 animate-pulse" />

  if (tickets.length === 0) {
    return (
      <div className="panel p-10 text-center">
        <p className="mb-4 text-sm text-muted">No tickets yet.</p>
        <Link
          href="/lottery"
          className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline"
        >
          Pick your numbers
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {tickets.map((ticket) => {
        const draw = draws.find((d) => d.id === ticket.drawId) ?? null
        const winning = draw?.status === 'drawn' ? draw.winningNumbers : []
        const won = ticket.settled && ticket.multiplier > 0

        return (
          <article key={ticket.id} className="panel p-4">
            <header className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <div className="flex items-center gap-2">
                <h2 className="tabular text-sm font-semibold">Draw #{ticket.drawIndex}</h2>
                {!ticket.settled ? (
                  <Badge tone="info">Waiting for the draw</Badge>
                ) : won ? (
                  <Badge tone="brand">Won</Badge>
                ) : (
                  <Badge tone="neutral">No prize</Badge>
                )}
              </div>
              <p className="text-xs text-faint">{now === null ? '' : formatAgo(ticket.createdAt, now)}</p>
            </header>

            <div className="flex flex-wrap items-center gap-4">
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted">Your numbers</p>
                <div className="flex flex-wrap gap-1.5">
                  {ticket.numbers.map((value) => (
                    <NumberChip
                      key={value}
                      value={value}
                      tone={winning.includes(value) ? 'brand' : 'muted'}
                    />
                  ))}
                </div>
              </div>

              {winning.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-medium text-muted">Drawn</p>
                  <div className="flex flex-wrap gap-1.5">
                    {winning.map((value) => (
                      <NumberChip
                        key={value}
                        value={value}
                        tone={ticket.numbers.includes(value) ? 'brand' : 'muted'}
                      />
                    ))}
                  </div>
                </div>
              )}

              <dl className="ml-auto grid grid-cols-3 gap-x-6 gap-y-1 text-right text-xs">
                <div>
                  <dt className="text-muted">Matched</dt>
                  <dd className="tabular text-sm font-semibold">
                    {ticket.settled ? `${ticket.matched} / ${pickCount}` : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Price</dt>
                  <dd className="tabular text-sm">
                    {ticket.price} {ticket.currency}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Payout</dt>
                  <dd className={cn('tabular text-sm font-semibold', won ? 'text-brand' : 'text-faint')}>
                    {ticket.settled ? `${ticket.payout} ${ticket.currency}` : '—'}
                  </dd>
                </div>
              </dl>
            </div>
          </article>
        )
      })}
    </div>
  )
}
