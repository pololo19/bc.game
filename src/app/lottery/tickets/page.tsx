import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { TicketList } from '@/components/lottery/TicketList'

export const metadata: Metadata = { title: 'My Lottery Tickets' }

export default function LotteryTicketsPage() {
  return (
    <div className="mx-auto w-full max-w-[1430px] space-y-6 px-3 py-4 sm:px-10 sm:py-6">
      <header>
        <Link
          href="/lottery"
          className="inline-flex items-center gap-1 text-xs font-semibold text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Lottery
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-ink">My Tickets</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
          Your most recent tickets. A ticket settles the moment its draw is made — matched numbers
          are highlighted, and the payout is the ticket price times the multiplier for that many
          matches.
        </p>
      </header>

      <TicketList />
    </div>
  )
}
