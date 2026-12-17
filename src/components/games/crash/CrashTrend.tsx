'use client'

import { useEffect, useMemo, useRef, type ReactElement } from 'react'
import { createPortal } from 'react-dom'
import { GripHorizontal, HelpCircle, X } from 'lucide-react'
import { TRENBALL_GREEN_AT, TRENBALL_MOON_AT } from '@/lib/games/trenball'
import { cn, formatMultiplier } from '@/lib/utils'
import { useDraggable } from './useDraggable'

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
      <div className="flex items-center gap-2 border-b border-line-soft bg-[#122b4d]/80 px-2.5 py-2 text-[11px] font-semibold text-muted">
        <span className={cn(ID_COLUMN, 'shrink-0 pl-1.5 text-[10px] text-faint')}>Round</span>
        <span className="grid flex-1 grid-cols-2 text-center">
          <span className="text-orange/90">Under {label}</span>
          <span className="text-brand/90">{label} and above</span>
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
                    i % 2 === 1 && 'bg-[#122b4d]/35',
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

export function buildTrendRoad(history: CrashRound[]) {
  const cells: { round: CrashRound; row: number; column: number; green: boolean }[] = []
  const occupied = new Set<string>()
  let start = -1, column = 0, row = 0
  let previous: boolean | undefined
  let tail = false
  for (const round of [...history].sort((a, b) => a.roundIndex - b.roundIndex)) {
    const green = round.crashPoint >= TRENBALL_GREEN_AT
    if (green !== previous) {
      column = ++start
      row = 0
      tail = false
      while (occupied.has(column + ',' + row)) column = ++start
    } else if (!tail && row < 5 && !occupied.has(column + ',' + (row + 1))) {
      row++
    } else {
      tail = true
      do { column++ } while (occupied.has(column + ',' + row))
    }
    cells.push({ round, row, column, green })
    occupied.add(column + ',' + row)
    previous = green
  }
  return cells
}

export function CrashTrend({
  history,
  onClose,
  anchor,
}: {
  history: CrashRound[]
  onClose: () => void
  anchor?: { top: number; right: number }
}): ReactElement {
  const panelRef = useRef<HTMLDivElement>(null)
  const { pos, onPointerDown, onPointerMove, onPointerUp, onPointerCancel } = useDraggable(panelRef)
  const scroller = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const road = useMemo(() => buildTrendRoad(history), [history])
  const columns = Math.max(14, ...road.map(cell => cell.column + 2))
  const cells = new Map(road.map(cell => [cell.column + ',' + cell.row, cell]))
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null
    closeButton.current?.focus()
    function onKey(event: KeyboardEvent) { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); previousFocus?.focus() }
  }, [onClose])
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth
  }, [road])
  const panel = (
      <div ref={panelRef} role="dialog" aria-label="Round trend chart" className="fixed z-[70] max-h-[calc(100dvh-1rem)] w-[min(92vw,18rem)] overflow-y-auto rounded-2xl border border-line-soft bg-panel p-2 shadow-2xl" style={pos ? { left: pos.x, top: pos.y } : anchor ? { top: anchor.top, right: anchor.right } : { top: '4.5rem', right: '1rem' }}>
        <div onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} className="relative mb-2 flex h-6 touch-none select-none cursor-grab items-center justify-center active:cursor-grabbing">
          <GripHorizontal className="absolute left-1 size-3.5 text-faint" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">Trend</h3>
          <button ref={closeButton} onPointerDown={event => event.stopPropagation()} type="button" onClick={onClose} aria-label="Close trend chart" className="absolute right-0 grid size-6 place-items-center rounded text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"><X className="size-4" aria-hidden /></button>
        </div>
        <div ref={scroller} className="no-scrollbar overflow-x-auto" tabIndex={0} aria-label="Round trends, oldest to newest. Scroll horizontally for earlier results.">
          <div className="grid gap-[3px]" style={{ gridTemplateColumns: 'repeat(' + columns + ', 17px)', gridTemplateRows: 'repeat(6, 17px)', width: 'max-content' }}>
            {Array.from({ length: columns * 6 }, (_, index) => {
              const column = Math.floor(index / 6), row = index % 6
              const cell = cells.get(column + ',' + row)
              const label = cell ? 'Round #' + cell.round.roundIndex + ': ' + formatMultiplier(cell.round.crashPoint) + (', ' + TIER_LABEL[tierOf(cell.round.crashPoint)]) : undefined
              return <div key={index} style={{ gridColumn: column + 1, gridRow: row + 1 }} className="flex items-center justify-center rounded-[6px] bg-elevated/40" title={label}>
                {cell && <span role="img" aria-label={label} className={cn('size-2.5 rounded-full', cell.round.crashPoint >= TRENBALL_MOON_AT ? 'bg-[#ffe600]' : TIER_DOT[tierOf(cell.round.crashPoint)])} />}
              </div>
            })}
          </div>
        </div>
        {road.length === 0 && <p className="px-1 pt-2 text-xs text-faint">No settled rounds yet.</p>}
        <details className="mt-2">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded px-0.5 py-1 text-sm font-semibold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"><HelpCircle className="size-[18px] shrink-0" aria-hidden />Understanding Trend Chart</summary>
          <div className="px-1 pb-1 pt-2 text-xs leading-relaxed text-muted">
            <p>Each dot is a settled round: orange is under 2.00×, green is 2.00× to under 10×, and yellow is 10× or higher. Read oldest to newest. Results on the same side of 2.00× stack downward; crossing that threshold starts a new column. Yellow dots remain part of the 2.00×-and-above streak. A streak continues right when it reaches the bottom or another dot.</p>
            <p className="mt-2">Scroll horizontally for earlier results. Past results do not predict the next round.</p>
          </div>
        </details>
      </div>
  )

  return createPortal(panel, document.body)
}
