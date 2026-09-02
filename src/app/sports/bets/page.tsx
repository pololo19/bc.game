'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Tabs } from '@/components/ui/Tabs'
import { useSession } from '@/store/session'
import { cn, timeAgo } from '@/lib/utils'

/* -------------------------------------------------------------------------- */
/*  Wire shapes — mirror of GET /api/sports/bets                               */
/* -------------------------------------------------------------------------- */

interface LegEvent {
  id: string
  sport: string
  league: string
  homeTeam: string
  awayTeam: string
  startsAt: string
  status: string
  homeScore: number | null
  awayScore: number | null
  hash: string
  /** Revealed only once the fixture has settled. */
  serverSeed: string | null
  settledAt: string | null
}

interface LegRow {
  id: string
  selectionId: string
  label: string
  oddsAtPlacement: number
  currentOdds: number
  result: string
  market: string
  marketKind: string
  event: LegEvent
}

interface SlipRow {
  id: string
  currency: string
  stake: string
  potentialPayout: string
  payout: string
  profit: string | null
  combinedOdds: number
  status: string
  legCount: number
  type: 'single' | 'accumulator'
  settledAt: string | null
  createdAt: string
  legs: LegRow[]
}

interface BetsResponse {
  bets: SlipRow[]
  nextCursor: string | null
  error?: string
}

type Filter = 'all' | 'open' | 'won' | 'lost' | 'void'

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
  { value: 'void', label: 'Void' },
]

const STATUS_STYLES: Record<string, string> = {
  open: 'bg-info/15 text-info',
  won: 'bg-brand/15 text-brand',
  lost: 'bg-danger/15 text-danger',
  void: 'bg-muted/15 text-muted',
}

const RESULT_STYLES: Record<string, string> = {
  pending: 'text-faint',
  won: 'text-brand',
  lost: 'text-danger',
  void: 'text-muted',
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function SportsBetsPage() {
  const user = useSession((s) => s.user)
  const sessionLoading = useSession((s) => s.loading)
  const openAuth = useSession((s) => s.openAuth)

  const [bets, setBets] = useState<SlipRow[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  /**
   * `timeAgo` reads the clock, so nothing time-derived may be printed until after
   * hydration. Until then the rows render without their timestamps.
   */
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const load = useCallback(
    async (status: Filter, from?: string) => {
      if (!user) return
      setLoading(true)
      try {
        const params = new URLSearchParams()
        if (status !== 'all') params.set('status', status)
        if (from) params.set('cursor', from)
        const query = params.toString()
        const res = await fetch(`/api/sports/bets${query ? `?${query}` : ''}`, { cache: 'no-store' })
        const data = (await res.json()) as BetsResponse
        if (!res.ok) throw new Error(data.error ?? 'Could not load your slips')

        setBets((prev) => (from ? [...prev, ...data.bets] : data.bets))
        setCursor(data.nextCursor)
        setError(null)
      } catch (err) {
        setError((err as Error).message)
      } finally {
        setLoading(false)
      }
    },
    [user],
  )

  useEffect(() => {
    void load(filter)
  }, [load, filter])

  if (!user) {
    return (
      <div className="mx-auto max-w-md p-10 text-center">
        <p className="mb-4 text-sm text-muted">
          {sessionLoading ? 'Checking your session…' : 'Sign in to see your sports bets.'}
        </p>
        {!sessionLoading && <Button onClick={() => openAuth('login')}>Sign in</Button>}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">My Slips</h1>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Legs are frozen at the price you took. A settled fixture reveals its server seed, so any
            result here can be recomputed from the hash the market was published with.
          </p>
        </div>
        <Link
          href="/sports"
          className="flex shrink-0 items-center gap-2 rounded-lg border border-line bg-elevated px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-line"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Board
        </Link>
      </header>

      <Tabs
        options={FILTERS}
        value={filter}
        onChange={(next) => {
          setFilter(next)
          setBets([])
          setCursor(null)
        }}
        size="sm"
        className="max-w-md"
      />

      {error && (
        <div className="panel flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm text-muted">{error}</p>
          <Button variant="secondary" onClick={() => void load(filter)}>
            Try again
          </Button>
        </div>
      )}

      {loading && bets.length === 0 && !error && <SlipSkeleton />}

      {!loading && !error && bets.length === 0 && (
        <div className="panel flex flex-col items-center gap-3 p-12 text-center">
          <h2 className="text-base font-semibold">
            {filter === 'all' ? 'No slips yet' : `No ${filter} slips`}
          </h2>
          <p className="max-w-sm text-sm text-muted">
            Pick an outcome on the board to place a single, or combine two matches into an
            accumulator.
          </p>
          <Link href="/sports">
            <Button variant="secondary">Go to the board</Button>
          </Link>
        </div>
      )}

      <div className="space-y-3">
        {bets.map((bet) => (
          <SlipCard key={bet.id} bet={bet} mounted={mounted} />
        ))}
      </div>

      {cursor && (
        <div className="text-center">
          <Button variant="secondary" onClick={() => void load(filter, cursor)} loading={loading}>
            Load more
          </Button>
        </div>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Slip                                                                       */
/* -------------------------------------------------------------------------- */

function SlipCard({ bet, mounted }: { bet: SlipRow; mounted: boolean }) {
  const settled = bet.status !== 'open'

  return (
    <article className="panel overflow-hidden">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line-soft px-4 py-3">
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase',
            bet.type === 'accumulator' ? 'bg-gold/15 text-gold' : 'bg-muted/15 text-muted',
          )}
        >
          {bet.type === 'accumulator' ? `Acca · ${bet.legCount} legs` : 'Single'}
        </span>
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase',
            STATUS_STYLES[bet.status] ?? STATUS_STYLES.void,
          )}
        >
          {bet.status}
        </span>
        <span className="text-xs text-faint">
          {mounted ? timeAgo(bet.settledAt ?? bet.createdAt) : ''}
        </span>
        <span className="tabular ml-auto text-sm font-bold text-brand">
          {bet.combinedOdds.toFixed(2)}×
        </span>
      </header>

      <ul className="divide-y divide-line-soft">
        {bet.legs.map((leg) => (
          <li key={leg.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">
                {leg.label}
                <span className="ml-2 text-[11px] font-normal text-muted">{leg.market}</span>
              </span>
              <span className="block truncate text-[11px] text-faint">
                {leg.event.homeTeam} v {leg.event.awayTeam}
                {leg.event.homeScore !== null && leg.event.awayScore !== null && (
                  <span className="tabular ml-2 text-muted">
                    {leg.event.homeScore}–{leg.event.awayScore}
                  </span>
                )}
                <span className="ml-2 font-mono" title={leg.event.serverSeed ?? leg.event.hash}>
                  {leg.event.serverSeed
                    ? `seed ${leg.event.serverSeed.slice(0, 8)}…`
                    : `hash ${leg.event.hash.slice(0, 8)}…`}
                </span>
              </span>
            </span>
            <span className="tabular shrink-0 text-sm">{leg.oddsAtPlacement.toFixed(2)}</span>
            <span
              className={cn(
                'w-14 shrink-0 text-right text-[11px] font-semibold tracking-wide uppercase',
                RESULT_STYLES[leg.result] ?? RESULT_STYLES.pending,
              )}
            >
              {leg.result}
            </span>
          </li>
        ))}
      </ul>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line-soft px-4 py-3 text-xs sm:grid-cols-4">
        <Figure label="Stake" value={`${bet.stake} ${bet.currency}`} />
        <Figure
          label={settled ? 'Returned' : 'Potential return'}
          value={`${settled ? bet.payout : bet.potentialPayout} ${bet.currency}`}
        />
        <Figure
          label="Profit"
          // Strings straight off the API — the sign is the only thing added here.
          value={
            bet.profit === null
              ? '—'
              : `${bet.status === 'won' ? '+' : ''}${bet.profit} ${bet.currency}`
          }
          tone={bet.profit === null ? 'muted' : bet.status === 'won' ? 'brand' : 'faint'}
        />
        <Figure label="Legs" value={String(bet.legCount)} />
      </dl>
    </article>
  )
}

function Figure({
  label,
  value,
  tone = 'ink',
}: {
  label: string
  value: string
  tone?: 'ink' | 'brand' | 'faint' | 'muted'
}) {
  return (
    <div>
      <dt className="text-[11px] text-faint">{label}</dt>
      <dd
        className={cn(
          'tabular font-medium',
          tone === 'brand' && 'text-brand',
          tone === 'faint' && 'text-faint',
          tone === 'muted' && 'text-muted',
        )}
      >
        {value}
      </dd>
    </div>
  )
}

function SlipSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading slips">
      {[0, 1, 2].map((card) => (
        <div key={card} className="panel overflow-hidden">
          <div className="flex items-center gap-3 border-b border-line-soft px-4 py-3">
            <span className="h-4 w-20 animate-pulse rounded-full bg-elevated" />
            <span className="h-4 w-12 animate-pulse rounded-full bg-elevated" />
            <span className="ml-auto h-4 w-12 animate-pulse rounded bg-elevated" />
          </div>
          <div className="space-y-2 px-4 py-3">
            <span className="block h-4 w-2/3 animate-pulse rounded bg-elevated" />
            <span className="block h-3 w-1/2 animate-pulse rounded bg-elevated" />
          </div>
        </div>
      ))}
    </div>
  )
}
