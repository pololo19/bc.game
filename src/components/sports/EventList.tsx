'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronDown, RefreshCw, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { MAX_SLIP_LEGS, useBetslip, type SlipLeg } from '@/store/betslip'
import { toast } from '@/store/toast'
import { cn } from '@/lib/utils'

/* -------------------------------------------------------------------------- */
/*  Wire shapes — mirror of GET /api/sports/events                             */
/* -------------------------------------------------------------------------- */

export interface SelectionDto {
  id: string
  label: string
  odds: number
  probability: number
  result: string
}

export interface MarketDto {
  id: string
  kind: string
  name: string
  status: string
  selections: SelectionDto[]
}

export interface EventDto {
  id: string
  sport: string
  league: string
  homeTeam: string
  awayTeam: string
  /** ISO string. Only ever turned into a local time inside an effect. */
  startsAt: string
  status: string
  hash: string
  markets: MarketDto[]
}

export interface LeagueDto {
  league: string
  sport: string
  events: EventDto[]
}

export interface ResultDto {
  id: string
  sport: string
  league: string
  homeTeam: string
  awayTeam: string
  startsAt: string
  settledAt: string | null
  homeScore: number | null
  awayScore: number | null
  hash: string
  serverSeed: string | null
}

interface BoardResponse {
  leagues: LeagueDto[]
  results: ResultDto[]
  houseEdge: number
  note: string
}

const REFRESH_MS = 60_000
const TICK_MS = 5_000

/* -------------------------------------------------------------------------- */
/*  Clock                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The only clock in this file, and it starts as `null`.
 *
 * Server render and first client render both see `null` and print a neutral
 * placeholder, so nothing time-derived can differ between the two. The real
 * value lands in an effect, after hydration.
 */
function useNow(intervalMs: number): number | null {
  const [now, setNow] = useState<number | null>(null)

  useEffect(() => {
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])

  return now
}

interface Kickoff {
  clock: string
  relative: string
  /** Under five minutes out — worth flagging, the price is about to go. */
  imminent: boolean
}

function kickoffFor(iso: string, now: number): Kickoff {
  const at = new Date(iso).getTime()
  const date = new Date(at)
  const sameDay = new Date(now).toDateString() === date.toDateString()
  const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  const clock = sameDay ? time : `${date.toLocaleDateString(undefined, { weekday: 'short' })} ${time}`

  const ms = at - now
  if (ms <= 0) return { clock, relative: 'starting', imminent: true }

  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return { clock, relative: `in ${Math.max(1, Math.floor(ms / 1000))}s`, imminent: true }
  if (minutes < 60) return { clock, relative: `in ${minutes}m`, imminent: minutes < 5 }
  const hours = Math.floor(minutes / 60)
  return { clock, relative: `in ${hours}h ${minutes % 60}m`, imminent: false }
}

/** sha256 hex is 64 chars; show enough to compare by eye, keep the full one in `title`. */
function truncateHash(hash: string): string {
  return `${hash.slice(0, 10)}…${hash.slice(-6)}`
}

/* -------------------------------------------------------------------------- */
/*  Board                                                                      */
/* -------------------------------------------------------------------------- */

export function EventList() {
  const [board, setBoard] = useState<BoardResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  const legs = useBetslip((s) => s.legs)
  const toggle = useBetslip((s) => s.toggle)
  const prune = useBetslip((s) => s.prune)

  const now = useNow(TICK_MS)

  const load = useCallback(
    async (mode: 'initial' | 'refresh') => {
      if (mode === 'refresh') setRefreshing(true)
      try {
        const res = await fetch('/api/sports/events', { cache: 'no-store' })
        const data = (await res.json()) as BoardResponse & { error?: string }
        if (!res.ok) throw new Error(data.error ?? 'Could not load the board')

        setBoard(data)
        setError(null)

        // Fixtures settle lazily on the server, so a kicked-off match simply
        // leaves the board. Legs pointing at one would be rejected at placement,
        // so they come off here — with a word about it, never silently.
        const live = data.leagues.flatMap((group) =>
          group.events.flatMap((event) => event.markets.flatMap((market) => market.selections.map((s) => s.id))),
        )
        const dropped = prune(live)
        for (const leg of dropped) {
          toast.info(`${leg.fixture} has kicked off — removed from your slip`)
        }
      } catch (err) {
        setError((err as Error).message)
      } finally {
        setRefreshing(false)
      }
    },
    [prune],
  )

  useEffect(() => {
    void load('initial')
    const id = setInterval(() => void load('refresh'), REFRESH_MS)
    return () => clearInterval(id)
  }, [load])

  const selectedIds = useMemo(() => new Set(legs.map((l) => l.selectionId)), [legs])
  /** eventId → the leg already on the slip, so a sibling button can warn it will swap. */
  const legByEvent = useMemo(() => new Map(legs.map((l) => [l.eventId, l])), [legs])

  const pick = useCallback(
    (event: EventDto, market: MarketDto, selection: SelectionDto) => {
      const leg: SlipLeg = {
        selectionId: selection.id,
        eventId: event.id,
        fixture: `${event.homeTeam} v ${event.awayTeam}`,
        league: event.league,
        startsAt: event.startsAt,
        market: market.name,
        marketKind: market.kind,
        label: selection.label,
        odds: selection.odds,
      }

      const result = toggle(leg)
      if (result.action === 'replaced') {
        toast.info(`${leg.fixture}: swapped ${result.previous.label} → ${leg.label}. One outcome per match.`)
      } else if (result.action === 'full') {
        toast.error(`A slip holds at most ${MAX_SLIP_LEGS} legs`)
      }
    },
    [toggle],
  )

  if (error && !board) {
    return (
      <div className="panel flex flex-col items-center gap-3 p-10 text-center">
        <p className="text-sm text-muted">{error}</p>
        <Button variant="secondary" onClick={() => void load('initial')}>
          Try again
        </Button>
      </div>
    )
  }

  if (!board) return <BoardSkeleton />

  const total = board.leagues.reduce((sum, group) => sum + group.events.length, 0)

  if (total === 0) {
    return (
      <div className="panel flex flex-col items-center gap-3 p-12 text-center">
        <h2 className="text-base font-semibold">No fixtures on the board</h2>
        <p className="max-w-sm text-sm text-muted">
          Every listed match has kicked off. The book tops itself back up on the next load — give it
          a moment and refresh.
        </p>
        <Button variant="secondary" onClick={() => void load('refresh')} loading={refreshing}>
          Refresh
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted">
          <span className="tabular font-semibold text-ink">{total}</span> fixtures ·{' '}
          <span className="tabular">{(board.houseEdge * 100).toFixed(0)}%</span> margin on every
          market
        </p>
        <button
          type="button"
          onClick={() => void load('refresh')}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-muted transition-colors hover:bg-elevated hover:text-ink"
        >
          <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} aria-hidden />
          Refresh
        </button>
      </div>

      {board.leagues.map((group) => (
        <LeagueSection
          key={group.league}
          group={group}
          collapsed={collapsed[group.league] ?? false}
          onToggle={() =>
            setCollapsed((prev) => ({ ...prev, [group.league]: !(prev[group.league] ?? false) }))
          }
          now={now}
          selectedIds={selectedIds}
          legByEvent={legByEvent}
          onPick={pick}
        />
      ))}

      <FairnessNote note={board.note} />
      {board.results.length > 0 && <ResultsPanel results={board.results} now={now} />}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  League                                                                     */
/* -------------------------------------------------------------------------- */

interface SectionProps {
  group: LeagueDto
  collapsed: boolean
  onToggle: () => void
  now: number | null
  selectedIds: Set<string>
  legByEvent: Map<string, SlipLeg>
  onPick: (event: EventDto, market: MarketDto, selection: SelectionDto) => void
}

function LeagueSection({ group, collapsed, onToggle, now, selectedIds, legByEvent, onPick }: SectionProps) {
  const sectionId = `league-${group.league.replace(/\s+/g, '-').toLowerCase()}`

  return (
    <section className="panel overflow-hidden">
      <h2>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-controls={sectionId}
          className="flex w-full items-center gap-2.5 px-4 py-3 text-left transition-colors hover:bg-elevated/50"
        >
          <ChevronDown
            className={cn('size-4 shrink-0 text-faint transition-transform', collapsed && '-rotate-90')}
            aria-hidden
          />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{group.league}</span>
          <span className="text-[11px] tracking-wide text-faint uppercase">{group.sport}</span>
          <span className="tabular rounded-full bg-elevated px-2 py-0.5 text-[11px] font-semibold text-muted">
            {group.events.length}
          </span>
        </button>
      </h2>

      {!collapsed && (
        <div id={sectionId} className="divide-y divide-line-soft border-t border-line-soft">
          {group.events.map((event) => (
            <EventRow
              key={event.id}
              event={event}
              now={now}
              selectedIds={selectedIds}
              slipLeg={legByEvent.get(event.id) ?? null}
              onPick={onPick}
            />
          ))}
        </div>
      )}
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/*  Event                                                                      */
/* -------------------------------------------------------------------------- */

interface RowProps {
  event: EventDto
  now: number | null
  selectedIds: Set<string>
  /** The leg this event already contributes to the slip, if any. */
  slipLeg: SlipLeg | null
  onPick: (event: EventDto, market: MarketDto, selection: SelectionDto) => void
}

function EventRow({ event, now, selectedIds, slipLeg, onPick }: RowProps) {
  const kickoff = now === null ? null : kickoffFor(event.startsAt, now)

  return (
    <article className={cn('p-4 transition-colors', slipLeg && 'bg-brand/[0.04]')}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="min-w-0 text-sm font-semibold">
          {event.homeTeam} <span className="font-normal text-faint">v</span> {event.awayTeam}
        </h3>
        <p className="tabular flex items-center gap-2 text-xs text-muted">
          {/* Placeholder until the clock exists on the client — see useNow. */}
          <span>{kickoff?.clock ?? '--:--'}</span>
          {kickoff && (
            <span className={cn(kickoff.imminent ? 'text-gold' : 'text-faint')}>{kickoff.relative}</span>
          )}
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {event.markets.map((market) => (
          <div key={market.id}>
            <p className="mb-1 truncate text-[11px] font-medium text-faint" title={market.name}>
              {market.name}
            </p>
            <div
              className={cn('grid gap-1.5', market.selections.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}
            >
              {market.selections.map((selection) => (
                <OddsButton
                  key={selection.id}
                  label={selection.label}
                  odds={selection.odds}
                  selected={selectedIds.has(selection.id)}
                  suspended={market.status !== 'open'}
                  swapsWith={
                    slipLeg && slipLeg.selectionId !== selection.id ? `${slipLeg.market} · ${slipLeg.label}` : null
                  }
                  onClick={() => onPick(event, market, selection)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      <p
        className="mt-3 flex items-center gap-1.5 text-[11px] text-faint"
        title={`Commitment hash: ${event.hash}`}
      >
        <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
        <span className="font-mono">{truncateHash(event.hash)}</span>
        <span className="min-w-0 truncate">
          — result derives from a seed committed before betting opened
        </span>
      </p>
    </article>
  )
}

function OddsButton({
  label,
  odds,
  selected,
  suspended,
  swapsWith,
  onClick,
}: {
  label: string
  odds: number
  selected: boolean
  suspended: boolean
  /** Non-null when picking this outcome would replace another leg from this event. */
  swapsWith: string | null
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={suspended}
      aria-pressed={selected}
      title={
        suspended
          ? 'Market suspended'
          : swapsWith
            ? `Replaces ${swapsWith} on your slip — one outcome per match`
            : undefined
      }
      className={cn(
        'flex h-11 flex-col items-center justify-center rounded-lg border px-1 transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
        'disabled:cursor-not-allowed disabled:opacity-50',
        selected
          ? 'border-brand bg-brand/15 text-brand'
          : 'border-line bg-surface text-ink hover:border-brand/40 hover:bg-elevated',
        // A dashed edge on the siblings of a picked outcome: this one swaps, not stacks.
        !selected && swapsWith && !suspended && 'border-dashed border-line',
      )}
    >
      <span className="w-full truncate text-[11px] leading-tight text-muted">{label}</span>
      <span className={cn('tabular text-sm leading-tight font-bold', selected && 'text-brand')}>
        {odds.toFixed(2)}
      </span>
    </button>
  )
}

/* -------------------------------------------------------------------------- */
/*  Fairness + results                                                         */
/* -------------------------------------------------------------------------- */

function FairnessNote({ note }: { note: string }) {
  return (
    <p className="flex items-start gap-2 rounded-xl border border-line-soft bg-surface px-4 py-3 text-xs leading-relaxed text-muted">
      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
      <span>{note}</span>
    </p>
  )
}

function ResultsPanel({ results, now }: { results: ResultDto[]; now: number | null }) {
  return (
    <section className="panel overflow-hidden">
      <h2 className="border-b border-line-soft px-4 py-3 text-sm font-semibold">
        Settled fixtures
        <span className="ml-2 text-xs font-normal text-faint">seed revealed, score recomputable</span>
      </h2>
      <ul className="divide-y divide-line-soft">
        {results.map((result) => (
          <li key={result.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-xs">
            <span className="min-w-0 flex-1 truncate text-muted">
              {result.homeTeam} v {result.awayTeam}
            </span>
            <span className="tabular font-semibold">
              {result.homeScore ?? '-'} — {result.awayScore ?? '-'}
            </span>
            <span className="tabular w-full truncate font-mono text-[11px] text-faint sm:w-auto">
              {result.serverSeed ? (
                <>
                  seed {truncateHash(result.serverSeed)}
                  {now !== null && result.settledAt ? (
                    <span className="ml-2 font-sans">
                      {new Date(result.settledAt).toLocaleTimeString(undefined, {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  ) : null}
                </>
              ) : (
                <>hash {truncateHash(result.hash)}</>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/*  Skeleton                                                                   */
/* -------------------------------------------------------------------------- */

function BoardSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading fixtures">
      {[0, 1].map((section) => (
        <section key={section} className="panel overflow-hidden">
          <div className="flex items-center gap-2.5 px-4 py-3">
            <span className="size-4 rounded bg-elevated" />
            <span className="h-4 w-40 animate-pulse rounded bg-elevated" />
          </div>
          <div className="divide-y divide-line-soft border-t border-line-soft">
            {[0, 1, 2].map((row) => (
              <div key={row} className="space-y-3 p-4">
                <div className="flex justify-between">
                  <span className="h-4 w-48 animate-pulse rounded bg-elevated" />
                  <span className="h-4 w-16 animate-pulse rounded bg-elevated" />
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  {[0, 1, 2].map((market) => (
                    <div key={market} className="grid grid-cols-3 gap-1.5">
                      {[0, 1, 2].map((cell) => (
                        <span key={cell} className="h-11 animate-pulse rounded-lg bg-elevated" />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
