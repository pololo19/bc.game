import type { Metadata } from 'next'
import Link from 'next/link'
import { History } from 'lucide-react'
import { BetSlip } from '@/components/sports/BetSlip'
import { EventList } from '@/components/sports/EventList'

export const metadata: Metadata = {
  title: 'Sportsbook',
  description:
    'Provably fair sportsbook: match result, totals and both-teams-to-score markets on simulated fixtures, each committed to a hashed seed before betting opens.',
}

export default function SportsPage() {
  return (
    // Bottom padding leaves room for the mobile bet-slip sheet to sit over nothing.
    <div className="mx-auto max-w-6xl space-y-6 p-4 pb-28 sm:p-6 lg:pb-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Sportsbook</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            Every fixture commits to <span className="text-ink">sha256(serverSeed)</span> before a
            single price goes up, and reveals the seed when it settles — so the scoreline can be
            recomputed and checked against the odds you were offered. One outcome per match on a
            slip; two or more matches make it an accumulator.
          </p>
        </div>
        <Link
          href="/sports/bets"
          className="flex shrink-0 items-center gap-2 rounded-lg border border-line bg-elevated px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-line"
        >
          <History className="size-4" aria-hidden />
          My slips
        </Link>
      </header>

      {/*
       * The aside is left to stretch (no `items-start`): a sticky rail can only
       * travel inside its own box, and a shrink-wrapped column has nowhere to go.
       */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <EventList />
        <BetSlip />
      </div>
    </div>
  )
}
