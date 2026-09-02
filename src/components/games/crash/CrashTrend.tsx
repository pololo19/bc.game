'use client'

import { useEffect, useMemo, type ReactElement } from 'react'
import { TRENBALL_GREEN_AT, TRENBALL_MOON_AT } from '@/lib/games/trenball'
import { cn, formatMultiplier } from '@/lib/utils'

/**
 * One settled round, as the crash feed publishes it.
 *
 * `hash` is the sha256 commitment that was posted BEFORE the round ran, so a
 * player can verify the result after the fact. It is optional because older
 * feeds (and `CrashGame`'s current state shape) omit it — every surface here
 * degrades to "not published yet" rather than pretending it has one.
 */
export interface CrashRound {
  roundIndex: number
  crashPoint: number
  hash?: string
}

/**
 * THE THREE BANDS
 * ---------------
 * A crash point sorts into exactly one of three bands, and the band is the only
 * thing that drives colour in the strip, the modal and the roadmap below. The
 * bands are not decoration: they are the Trenball picks, so the history strip
 * teaches the bet. `red` covers `crash` too — a 1.00x bust wins BOTH of those
 * picks, and `green` overlaps `moon` the same way, which is why three bands
 * cover four picks.
 *
 * Thresholds come from the Trenball module rather than from literals here, so
 * the strip can never drift from what the picks actually pay.
 */
export type CrashTier = 'red' | 'green' | 'moon'

export function tierOf(crashPoint: number): CrashTier {
  if (crashPoint < TRENBALL_GREEN_AT) return 'red'
  if (crashPoint < TRENBALL_MOON_AT) return 'green'
  return 'moon'
}

/*
 * Tailwind scans source text for class names, so every class has to appear as a
 * literal — these lookups exist instead of building `text-${tier}` at runtime,
 * which would compile to nothing. All three tones are semantic tokens, so every
 * surface repaints itself correctly under `html[data-theme='light']`.
 *
 * This vocabulary lives in this file, not in CrashHistory, purely to keep the
 * dependency one-way: CrashHistory renders CrashTrend, so CrashTrend must not
 * import back from it.
 */
export const TIER_TEXT: Record<CrashTier, string> = {
  red: 'text-orange',
  green: 'text-brand',
  moon: 'text-gold',
}

export const TIER_DOT: Record<CrashTier, string> = {
  red: 'bg-orange',
  green: 'bg-brand',
  moon: 'bg-gold',
}

export const TIER_CHIP: Record<CrashTier, string> = {
  red: 'border-orange/25 bg-orange/10',
  green: 'border-brand/20 bg-brand/10',
  moon: 'border-gold/25 bg-gold/10',
}

export const TIER_LABEL: Record<CrashTier, string> = {
  red: 'Red',
  green: 'Green',
  moon: 'Moon',
}

export const TIER_RANGE: Record<CrashTier, string> = {
  red: `Under ${formatMultiplier(TRENBALL_GREEN_AT)}`,
  green: `${formatMultiplier(TRENBALL_GREEN_AT)} – ${formatMultiplier(TRENBALL_MOON_AT)}`,
  moon: `${formatMultiplier(TRENBALL_MOON_AT)} and up`,
}

/** Low → high, so legends and summaries always list the bands in one order. */
export const TIER_ORDER: readonly CrashTier[] = ['red', 'green', 'moon']

/**
 * Rows in the roadmap. Six is the baccarat "big road" convention and it keeps
 * the popover a fixed height no matter how many rounds have piled up — the
 * board grows sideways into its own scroller instead.
 */
const ROAD_ROWS = 6

/** Ten columns of history is plenty to look at; older rounds fall off the left. */
const ROAD_LIMIT = ROAD_ROWS * 20

/**
 * The Trend popover behind the grid button: a dot-matrix roadmap of settled
 * rounds. Dots fill top-to-bottom then wrap to the next column, oldest at the
 * left, so a streak reads as a block of one colour.
 *
 * It is a picture of the past and nothing more — see the explainer at the foot,
 * which says so in as many words.
 */
export function CrashTrend({
  history,
  onClose,
}: {
  history: CrashRound[]
  onClose: () => void
}): ReactElement {
  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  // Oldest → newest: a roadmap reads left-to-right in time, which is the
  // opposite of the strip. Sorted on a copy — `history` is a prop.
  const road = useMemo(() => {
    const chronological = [...history].sort((a, b) => a.roundIndex - b.roundIndex)
    return chronological.slice(Math.max(0, chronological.length - ROAD_LIMIT))
  }, [history])

  const counts = useMemo(() => {
    const tally: Record<CrashTier, number> = { red: 0, green: 0, moon: 0 }
    for (const round of road) tally[tierOf(round.crashPoint)] += 1
    return tally
  }, [road])

  const newestIndex = road.length > 0 ? road[road.length - 1].roundIndex : null

  return (
    <>
      {/* Click-catcher: anywhere outside the panel dismisses it. */}
      <div className="fixed inset-0 z-40" onClick={onClose} aria-hidden />

      <div
        role="dialog"
        aria-label="Round trend chart"
        className="animate-rise absolute top-full right-0 z-50 mt-2 w-[min(92vw,30rem)] rounded-card border border-line bg-panel p-3 shadow-2xl"
      >
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink">Trend</h3>
          <p className="tabular text-[11px] text-faint">
            {road.length} {road.length === 1 ? 'round' : 'rounds'} · oldest left
          </p>
        </div>

        {road.length === 0 ? (
          <p className="py-3 text-xs text-faint">No rounds yet — the first result lands soon.</p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-line-soft bg-surface p-2">
              {/*
               * `grid-flow-col` + a fixed row count is what produces the big-road
               * fill order: the browser lays items down the column, then starts a
               * new one. No index arithmetic, and it stays correct at any length.
               */}
              <ol className="grid w-max grid-flow-col grid-rows-6 gap-1.5">
                {road.map((round) => {
                  const tier = tierOf(round.crashPoint)
                  return (
                    <li key={round.roundIndex} className="flex">
                      <span
                        title={`Round #${round.roundIndex} · ${formatMultiplier(round.crashPoint)} · ${TIER_LABEL[tier]}`}
                        className={cn(
                          'block size-3 rounded-full',
                          TIER_DOT[tier],
                          round.roundIndex === newestIndex && 'ring-2 ring-ink/40',
                        )}
                        aria-hidden
                      />
                      {/* The dot carries the meaning visually; this carries it to a screen reader. */}
                      <span className="sr-only">
                        Round {round.roundIndex}: {formatMultiplier(round.crashPoint)},{' '}
                        {TIER_LABEL[tier]}
                      </span>
                    </li>
                  )
                })}
              </ol>
            </div>

            <ul className="mt-2 grid grid-cols-3 gap-1.5">
              {TIER_ORDER.map((tier) => (
                <li
                  key={tier}
                  className={cn(
                    'flex flex-col gap-0.5 rounded-lg border px-2 py-1.5',
                    TIER_CHIP[tier],
                  )}
                >
                  <span className="flex items-center gap-1.5 leading-none">
                    <span
                      className={cn('size-1.5 shrink-0 rounded-full', TIER_DOT[tier])}
                      aria-hidden
                    />
                    <span className={cn('text-[11px] font-semibold', TIER_TEXT[tier])}>
                      {TIER_LABEL[tier]}
                    </span>
                  </span>
                  <span className="tabular text-[10px] leading-none text-faint">
                    {TIER_RANGE[tier]}
                  </span>
                  <span className="tabular text-[11px] leading-none text-muted">
                    {counts[tier]} of {road.length}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="mt-2.5 rounded-lg border border-line-soft bg-surface p-2.5">
          <h4 className="mb-1 text-[11px] font-semibold text-ink">
            Understanding the trend chart
          </h4>
          <p className="text-[11px] leading-relaxed text-muted">
            Each dot is one settled round, coloured by the band it landed in — the same three
            bands the Trenball picks pay on. Dots fill top to bottom, then wrap to the next
            column, so the oldest round is top-left and the newest carries a ring.
          </p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            <span className="font-semibold text-ink">It has no predictive value.</span> This is a
            drawing of results that have already settled. Every round&rsquo;s crash point comes
            from its own independently committed seed, so a column of one colour does not make
            another colour due, and nothing on this chart changes the odds of the next round.
          </p>
        </div>
      </div>
    </>
  )
}
