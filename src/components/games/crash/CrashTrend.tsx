'use client'

import { useEffect, useMemo, type ReactElement } from 'react'
import { HelpCircle } from 'lucide-react'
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

/**
 * The chip fills are plain classes from globals.css rather than `bg-orange/10`
 * because they have to be OPAQUE — the analysis board draws a thread behind its
 * chips, and a 10% alpha would let it run straight through them. They read the
 * same as the old tints: the colour is mixed against the card ground instead of
 * layered over it. Pair with `border` for the width.
 */
export const TIER_CHIP: Record<CrashTier, string> = {
  red: 'chip-red',
  green: 'chip-green',
  moon: 'chip-moon',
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

/** Rounds the popover lists. Twenty is a screen's worth of trend at a glance. */
const ROAD_LIMIT = 20

/**
 * The round-id gutter on the board, and the inset the thread is drawn at. These
 * two MUST agree: the thread is one SVG stretched across the whole board rather
 * than a segment per row, so it has to start where the track starts — past the
 * id column (3rem) and the `gap-2` after it (0.5rem).
 */
const ID_COLUMN = 'w-12'
const TRACK_INSET = 'left-14'

/**
 * The green thread through the board: one polyline joining each round to the one
 * before it, so alternation across the split is a shape rather than a column of
 * chips you have to read down.
 *
 * The geometry is a pure function of the page — no refs, no measuring, nothing
 * that has to re-run when the panel resizes. Anchors are the two column centres
 * (25 and 75 across the track) and rows are uniformly tall, which puts the i-th
 * round at (i + 0.5) / n of the height. `preserveAspectRatio="none"` lets that
 * 100×100 viewBox stretch to whatever the track actually measures, and
 * `vector-effect` keeps the stroke 2px wide instead of stretching with it.
 *
 * Green regardless of the bands it joins: the thread is the path between rounds,
 * not a verdict on any one of them — the chips carry the colour.
 */
function TrendThread({
  rounds,
  threshold,
}: {
  rounds: CrashRound[]
  threshold: number
}): ReactElement | null {
  // A single round has nothing to join, and the empty board is handled upstream.
  if (rounds.length < 2) return null

  const points = rounds
    .map((round, i) => {
      const x = round.crashPoint < threshold ? 25 : 75
      const y = ((i + 0.5) / rounds.length) * 100
      return `${x},${y.toFixed(4)}`
    })
    .join(' ')

  return (
    <div
      className={cn('pointer-events-none absolute inset-y-0 right-0', TRACK_INSET)}
      aria-hidden
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="h-full w-full text-brand"
      >
        {/* `currentColor` rather than a stroke utility, so the one green here is
            the same token every other brand-coloured surface reads. */}
        <polyline
          points={points}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  )
}

/**
 * THE TREND BOARD — one round per row, newest at the top, exactly as the
 * reference draws it: the round id in a gutter, the multiplier as a chip parked
 * in the column for its side of the split, and a thread joining consecutive
 * rounds so a zig-zag reads as alternation and a straight run down one side
 * reads as a combo.
 *
 * Shared, not duplicated: the Trend popover splits at the Green threshold, which
 * is the band boundary the game itself pays on, while the Analysis tab splits
 * wherever the player points it. Same board, one number apart.
 *
 * Returns a fragment — the caller owns the card, and adds a footer to it if it
 * has one to add.
 */
export function TrendBoard({
  rounds,
  threshold,
}: {
  /** Newest first: the thread is drawn in the order the rows are given. */
  rounds: CrashRound[]
  threshold: number
}): ReactElement {
  const label = formatMultiplier(threshold)

  return (
    <>
      {/* Headers live outside the scroller so they stay put, and carry the same
          `ID_COLUMN` spacer and `gap-2` the rows do so the columns line up. */}
      <div className="flex items-center gap-2 border-b border-line-soft px-2.5 py-2 text-[11px] font-medium text-muted">
        <span className={cn(ID_COLUMN, 'shrink-0 pl-1.5 text-[10px] text-faint')}>Round</span>
        <span className="grid flex-1 grid-cols-2 text-center">
          <span>Under {label}</span>
          <span>{label} and above</span>
        </span>
      </div>

      <div className="max-h-[40vh] overflow-y-auto px-2.5 py-1.5">
        <div className="relative">
          <TrendThread rounds={rounds} threshold={threshold} />

          {/* `relative` lifts the rows over the thread, which is what makes the
              chips read as beads on it rather than boxes behind it. */}
          <ol className="relative flex flex-col">
            {rounds.map((round, i) => {
              const tier = tierOf(round.crashPoint)
              const isBelow = round.crashPoint < threshold
              return (
                <li
                  key={round.roundIndex}
                  className={cn(
                    // Fixed height: the thread puts the i-th round at
                    // (i + 0.5) / n of the board, which is only true while every
                    // row measures the same.
                    'flex h-7 items-center gap-2 rounded-md',
                    i % 2 === 1 && 'bg-elevated/25',
                  )}
                >
                  <span
                    className={cn(
                      ID_COLUMN,
                      'tabular shrink-0 pl-1.5 text-[10px] leading-none text-faint',
                    )}
                  >
                    {round.roundIndex}
                  </span>
                  <span className="grid flex-1 grid-cols-2">
                    <span
                      className={cn('flex justify-center', isBelow ? 'col-start-1' : 'col-start-2')}
                    >
                      <span
                        title={`Round #${round.roundIndex} · ${formatMultiplier(round.crashPoint)} · ${TIER_LABEL[tier]}`}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5',
                          TIER_CHIP[tier],
                        )}
                      >
                        <span
                          className={cn('size-1 shrink-0 rounded-full', TIER_DOT[tier])}
                          aria-hidden
                        />
                        <span className={cn('tabular text-[11px] font-semibold', TIER_TEXT[tier])}>
                          {formatMultiplier(round.crashPoint)}
                        </span>
                      </span>
                    </span>
                  </span>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </>
  )
}

/**
 * The Trend popover behind the grid button: the last rounds as a trend board,
 * split at the Green threshold — the same 2.00x line the Trenball picks pay on,
 * so the panel reads the bet rather than an arbitrary cut.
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

  // Newest first, which is the direction the board reads: the latest round is
  // the top row. Sorted on a copy — `history` is a prop.
  const road = useMemo(
    () => [...history].sort((a, b) => b.roundIndex - a.roundIndex).slice(0, ROAD_LIMIT),
    [history],
  )

  const counts = useMemo(() => {
    const tally: Record<CrashTier, number> = { red: 0, green: 0, moon: 0 }
    for (const round of road) tally[tierOf(round.crashPoint)] += 1
    return tally
  }, [road])

  return (
    <>
      {/* Click-catcher: anywhere outside the panel dismisses it. */}
      <div className="fixed inset-0 z-40" onClick={onClose} aria-hidden />

      <div
        role="dialog"
        aria-label="Round trend chart"
        className="animate-rise absolute top-full right-0 z-50 mt-2 w-[min(92vw,24rem)] rounded-card border border-line bg-panel p-3 shadow-2xl"
      >
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink">Trend</h3>
          <p className="tabular text-[11px] text-faint">
            {road.length} {road.length === 1 ? 'round' : 'rounds'} · newest first
          </p>
        </div>

        {road.length === 0 ? (
          <p className="py-3 text-xs text-faint">No rounds yet — the first result lands soon.</p>
        ) : (
          <>
            <div className="overflow-hidden rounded-lg border border-line-soft bg-surface">
              <TrendBoard rounds={road} threshold={TRENBALL_GREEN_AT} />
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

        {/*
          Collapsed by default. The warning underneath matters, but it is two
          paragraphs of reading in a popover people open to glance at a shape — a
          <details> keeps it one click away and costs no state or keyboard work.
        */}
        <details className="group mt-2.5 rounded-lg bg-surface">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-semibold text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
            <HelpCircle className="size-3.5 shrink-0 text-faint" aria-hidden />
            Understanding Trend Chart
          </summary>

          <div className="px-2.5 pb-2.5">
            <p className="text-[11px] leading-relaxed text-muted">
              One row per settled round, newest at the top. A round that crashed under{' '}
              {formatMultiplier(TRENBALL_GREEN_AT)} sits in the left column and one that reached it
              sits in the right, with the thread joining them in order — so alternation zig-zags and
              a run down one side is a combo. The chip&rsquo;s colour is the band the round landed
              in, the same three bands the Trenball picks pay on.
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              <span className="font-semibold text-ink">It has no predictive value.</span> This is a
              drawing of results that have already settled. Every round&rsquo;s crash point comes
              from its own independently committed seed, so a run down one side does not make the
              other side due, and nothing on this chart changes the odds of the next round.
            </p>
          </div>
        </details>
      </div>
    </>
  )
}
