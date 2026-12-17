'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
} from 'react'
import { createPortal } from 'react-dom'
import { useDraggable } from './useDraggable'
import { ChevronLeft, ChevronRight, Copy, Grip, GripHorizontal, History, X } from 'lucide-react'
import { Tabs } from '@/components/ui/Tabs'
import { cn, formatMultiplier } from '@/lib/utils'
import {
  CrashTrend,
  TrendBoard,
  TIER_DOT,
  TIER_LABEL,
  TIER_ORDER,
  TIER_RANGE,
  TIER_TEXT,
  tierOf,
  type CrashRound,
} from './CrashTrend'

/**
 * The round shape this strip renders. `hash` is ADDITIVE — every existing call
 * site that passes `{ roundIndex, crashPoint }[]` still type-checks, and the
 * provably-fair column simply shows "not published yet" for those rounds.
 */
export type CrashHistoryEntry = CrashRound

/**
 * Chips in the inline strip. The feed carries 30 rounds and both the modal and
 * the trend popover still read all of them — this caps the STRIP only, which is
 * a glance at the last few results, not the history surface.
 */
const STRIP_ROUNDS = 7

/** Rounds per page in the Analysis chip board. */
const CHIPS_PER_PAGE = 12
const MAX_HISTORY_PAGES = 100
const MAX_HISTORY_ROUNDS = CHIPS_PER_PAGE * MAX_HISTORY_PAGES

/** The split the Analysis tab opens on, and the fallback while the input is unparseable. */
const DEFAULT_THRESHOLD = 2

const ICON_BUTTON =
  'inline-flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ' +
  'disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent'

/** Pin a floating panel just under a toolbar button, right-aligned to it. */
export type PanelAnchor = { top: number; right: number }

function anchorBelow(el: HTMLElement | null): PanelAnchor | undefined {
  if (!el) return undefined
  const rect = el.getBoundingClientRect()
  return {
    top: rect.bottom + 8,
    right: Math.max(8, window.innerWidth - rect.right),
  }
}

function iconButtonTone(active: boolean): string {
  return active
    ? 'border-line bg-elevated text-ink'
    : 'border-line-soft text-muted hover:bg-elevated hover:text-ink'
}

/**
 * Round-history strip: the last crash points, newest first, banded into the
 * three Trenball colours so a run of Red rounds or a Moon hit is readable at a
 * glance. `tierOf` and the colour maps live in ./CrashTrend — one vocabulary,
 * shared by the strip, the modal and the roadmap.
 *
 * The two icon buttons open one surface each, and never both: the clock opens
 * the draggable History/Analysis panel, the grid opens the Trend popover.
 */
export function CrashHistory({ history }: { history: CrashHistoryEntry[] }): ReactElement {
  const [panelOpen, setPanelOpen] = useState(false)
  const [trendOpen, setTrendOpen] = useState(false)

  // Newest first regardless of the order the round feed happens to send. Sorted
  // on a copy — `history` is a prop and stays untouched.
  const rounds = useMemo(
    () => [...history].sort((a, b) => b.roundIndex - a.roundIndex),
    [history],
  )

  /**
   * The strip runs OLDEST → NEWEST, so a result lands on the right and the run
   * reads left to right like a timeline — BC.Game's order. `rounds` itself stays
   * newest-first for the modal and the trend, which are tables and want the
   * latest row at the top. `slice` copies first, so `reverse` is not mutating
   * the sorted array the other two surfaces share.
   */
  const strip = useMemo(() => rounds.slice(0, STRIP_ROUNDS).reverse(), [rounds])

  const isEmpty = rounds.length === 0

  const stripRef = useRef<HTMLDivElement>(null)
  const historyBtnRef = useRef<HTMLButtonElement>(null)
  const trendBtnRef = useRef<HTMLButtonElement>(null)
  const [historyAnchor, setHistoryAnchor] = useState<PanelAnchor>()
  const [trendAnchor, setTrendAnchor] = useState<PanelAnchor>()
  const newest = rounds[0]?.roundIndex

  /**
   * Hold the scroller at its right edge as rounds land. With the newest chip
   * last, the end that overflows is the end worth seeing, so a strip parked at
   * scrollLeft 0 would hide the result the player is waiting on. Assigning past
   * the maximum is fine — the browser clamps it.
   */
  useEffect(() => {
    const el = stripRef.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [newest])

  // Stable identities: both surfaces register their Escape listener against the
  // `onClose` they were handed, so a fresh closure each render would re-bind it
  // on every render.
  const closePanel = useCallback(() => setPanelOpen(false), [])
  const closeTrend = useCallback(() => setTrendOpen(false), [])

  function openPanel(): void {
    setHistoryAnchor(anchorBelow(historyBtnRef.current))
    setPanelOpen(true)
  }

  function toggleTrend(): void {
    if (!trendOpen) setTrendAnchor(anchorBelow(trendBtnRef.current))
    setTrendOpen(!trendOpen)
  }

  return (
    <section aria-label="Round history" className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        {/*
         * ONE RAIL, the reference's shape: a fixed-height rounded bar holding
         * the results, with the clock button INSET at its right end rather than
         * bolted on as a full-height cell. `pr-10` is what reserves the room the
         * absolute button sits in, so the chips never run underneath it.
         *
         * `bg-elevated` is the ONLY tone that gives this bar a ground here: it
         * lives inside a `.panel`, and `--color-surface` holds the same value as
         * `--color-panel` in both themes, so a surface-toned rail is invisible,
         * while `bg-canvas` is a single shade off it. Elevated is a step UP from
         * the card, which is the reference's relationship to its canvas too.
         * The clock button then steps back to `bg-panel` — our palette has no
         * fourth tone above elevated, so the inset tile reads by contrast in the
         * other direction rather than by climbing another layer.
         *
         * `min-w-0` is load-bearing: a flex child defaults to `min-width: auto`,
         * which lets a long strip stretch the row and push the whole page into a
         * horizontal scroll. With it, overflow stays inside this container.
         */}
        <div className="relative h-9 min-w-0 flex-1 overflow-hidden rounded-lg bg-elevated/30 pr-10 sm:h-10">
          {isEmpty ? (
            <p className="flex h-full items-center px-3 text-xs text-faint">
              No rounds yet — the first result lands soon.
            </p>
          ) : (
            <div ref={stripRef} className="no-scrollbar h-full overflow-x-auto px-1.5">
              {/*
               * A GRID of equal columns, as the reference builds it: every chip
               * gets `1fr` of the rail, so nine of them land flush against the
               * clock button with nothing left to scroll. The template counts the
               * chips actually on screen rather than `STRIP_ROUNDS`, so a feed
               * that has only produced three rounds still fills the bar instead
               * of leaving a gap where the rest will go.
               *
               * `minmax` floors a column at 4.25rem — the width below which a
               * value stops fitting — and only under that, a phone essentially,
               * does the row overflow at all. `no-scrollbar` keeps that case
               * swipeable without parking an 8px bar under the strip.
               */}
              <ol
                aria-label={`Last ${STRIP_ROUNDS} rounds, oldest first`}
                className="grid h-full gap-1"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(strip.length, 1)}, minmax(4.25rem, 1fr))`,
                }}
              >
                {strip.map((round) => (
                  <li key={round.roundIndex} className="min-w-0">
                    <RoundChip round={round} />
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Inset, not a divider: a tile of its own floating on the rail,
              which is how the reference separates it from the results. */}
          <button
            ref={historyBtnRef}
            type="button"
            onClick={openPanel}
            disabled={isEmpty}
            aria-label="Open round history and analysis"
            aria-haspopup="dialog"
            aria-expanded={panelOpen}
            className={cn(
              'absolute inset-y-1 right-1 grid w-8 place-items-center rounded-md bg-panel transition-colors',
              'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand',
              'disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100',
              panelOpen ? 'text-ink brightness-110' : 'text-muted hover:text-ink hover:brightness-110',
            )}
          >
            <History className="size-4" aria-hidden />
          </button>
        </div>

        {/* `relative` anchors the Trend popover to the button that opens it. */}
        <div className="relative z-[70] shrink-0">
          <button
            ref={trendBtnRef}
            type="button"
            onClick={toggleTrend}
            disabled={isEmpty}
            aria-label="Show the round trend chart"
            aria-haspopup="dialog"
            aria-expanded={trendOpen}
            className={cn(
              // Same ground as the rail, as the reference gives it — the two
              // read as one control strip rather than a bar plus a stray button.
              'grid size-9 place-items-center rounded-lg bg-elevated transition-colors sm:size-10',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
              'disabled:cursor-not-allowed disabled:opacity-40',
              trendOpen ? 'text-brand brightness-110' : 'text-muted hover:text-ink hover:brightness-110',
            )}
          >
            {/* The reference's 3×3 dot grid rather than lucide's four panes. */}
            <Grip className="size-4" aria-hidden />
          </button>

          {trendOpen && !isEmpty && (
            <CrashTrend history={rounds} onClose={closeTrend} anchor={trendAnchor} />
          )}
        </div>
      </div>

      <HistoryPanel open={panelOpen} onClose={closePanel} rounds={rounds} anchor={historyAnchor} />
    </section>
  )
}

/**
 * One round in the strip, laid out as the reference lays it out: a 10px band dot
 * on the left, vertically centred against a two-line stack — dim round id over
 * the band-coloured multiplier.
 *
 * The chip itself is NEUTRAL. The tier shows in the dot and the figure only,
 * which is how BC.Game reads a run at a glance: nine identical tiles where the
 * colour of the number is the signal. The tinted chip fills stay on the trend
 * board, where the fill is the data rather than decoration.
 */
function RoundChip({ round }: { round: CrashHistoryEntry }): ReactElement {
  const tier = tierOf(round.crashPoint)
  // Split so the times sign can be set smaller than the figure, as the
  // reference does. `formatMultiplier` always ends in exactly one "x".
  const value = formatMultiplier(round.crashPoint).slice(0, -1)

  return (
    <div
      title={`Round #${round.roundIndex} crashed at ${formatMultiplier(round.crashPoint)} · ${TIER_LABEL[tier]}`}
      className="flex h-full min-w-0 items-center justify-center gap-1.5 px-1.5"
    >
      <span className={cn('size-2.5 shrink-0 rounded-full', TIER_DOT[tier])} aria-hidden />

      {/* `min-w-0` on the stack, not the lines: without it the flex column keeps
          its content width and the whole chip pushes past its grid column. */}
      <span className="flex min-w-0 flex-col">
        <span className="tabular truncate text-xs leading-tight font-semibold text-faint">
          {round.roundIndex}
        </span>
        {/* 12px on a narrow rail, 14px once there is room — the reference's own
            step. `truncate` is the guard for a five-figure crash point on a
            phone-width rail, not a layout tool. */}
        <span
          className={cn(
            'tabular truncate text-xs leading-tight font-extrabold sm:text-sm',
            TIER_TEXT[tier],
          )}
        >
          {value}
          <span className="text-[0.8em] font-bold opacity-70">&times;</span>
        </span>
      </span>
    </div>
  )
}

type ModalTab = 'history' | 'analysis'

const TAB_OPTIONS: { value: ModalTab; label: string }[] = [
  { value: 'history', label: 'History' },
  { value: 'analysis', label: 'Analysis' },
]

/**
 * The clock button's surface — a floating panel, not a modal: there is no
 * backdrop and no scroll lock, so the round history stays up WHILE the player
 * keeps betting, and it can be dragged clear of the chart or the bet panel
 * instead of blocking either. Only Escape and its own close button dismiss it;
 * there is deliberately no click-outside-to-close, since every click outside
 * it is the player still using the page underneath.
 */
function HistoryPanel({
  open,
  onClose,
  rounds,
  anchor,
}: {
  open: boolean
  onClose: () => void
  rounds: CrashRound[]
  anchor?: PanelAnchor
}): ReactElement | null {
  const [tab, setTab] = useState<ModalTab>('analysis')
  const [archive, setArchive] = useState<CrashRound[] | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const { pos, onPointerDown, onPointerMove, onPointerUp, onPointerCancel } =
    useDraggable(panelRef)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    void fetch('/api/crash/history', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { rounds?: CrashRound[] } | null) => {
        if (!cancelled && Array.isArray(data?.rounds)) {
          setArchive(data.rounds.slice(0, MAX_HISTORY_ROUNDS))
        }
      })
      .catch(() => {
        /* keep live strip fallback */
      })
    return () => {
      cancelled = true
    }
  }, [open])

  const allRounds = useMemo(() => {
    if (!archive || archive.length === 0) return rounds
    const seen = new Set(rounds.map((r) => r.roundIndex))
    const merged = [...rounds]
    for (const r of archive) {
      if (!seen.has(r.roundIndex)) {
        seen.add(r.roundIndex)
        merged.push(r)
      }
      if (merged.length >= MAX_HISTORY_ROUNDS) break
    }
    return merged
  }, [rounds, archive])

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const panel = (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Round history"
      className="panel fixed z-[70] flex max-h-[75dvh] w-[min(92vw,20rem)] flex-col overflow-hidden bg-panel shadow-2xl"
      style={
        pos
          ? { left: pos.x, top: pos.y }
          : anchor
            ? { top: anchor.top, right: anchor.right }
            : { top: '4.5rem', right: '1rem' }
      }
    >
      {/* The drag handle. `touch-none` stops a touch-drag here from also
          scrolling the page underneath — the same reason a native app disables
          scroll gestures while a window is being moved. */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        className="flex touch-none select-none cursor-grab items-center justify-between gap-3 bg-elevated/40 px-3 py-3 active:cursor-grabbing"
      >
        <span className="relative flex flex-1 items-center justify-center gap-2">
          <GripHorizontal className="absolute left-0 size-3 shrink-0 text-faint" aria-hidden />
          <span className="text-sm font-bold text-ink">History</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          // `stopPropagation`: the button sits inside the drag handle's own
          // hit area, and without this a click on it also registers as a
          // zero-distance drag start on the header behind it.
          onPointerDown={(event) => event.stopPropagation()}
          className="shrink-0 rounded-md p-1 text-faint transition-colors hover:bg-elevated hover:text-ink"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <div
          role="tablist"
          aria-label="Round history views"
          className="grid grid-cols-2 gap-1 rounded-xl border border-line-soft bg-canvas/70 p-1"
        >
          {TAB_OPTIONS.map((option) => {
            const active = tab === option.value
            return (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(option.value)}
                className={cn(
                  'rounded-lg py-1.5 text-xs font-semibold transition-colors',
                  active
                    ? 'border border-brand/40 bg-brand/15 text-brand shadow-[0_0_12px_-4px_rgba(0,186,230,0.45)]'
                    : 'border border-transparent text-muted hover:text-ink',
                )}
              >
                {option.label}
              </button>
            )
          })}
        </div>
        <div role="tabpanel" aria-label={tab === 'history' ? 'History' : 'Analysis'} className="mt-3">
          {tab === 'history' ? <HistoryTable rounds={allRounds} /> : <AnalysisPanel rounds={allRounds} />}
        </div>
      </div>
    </div>
  )

  return createPortal(panel, document.body)
}

/**
 * A hash is 64 hex characters; showing the head and tail is enough to eyeball a
 * match, and the full value is one hover (or one copy) away.
 */
function truncateHash(hash: string): string {
  return hash.length <= 9 ? hash : `${hash.slice(0, 9)}…`
}

/** Header sits on the modal's own ground so the rows scroll cleanly under it. */
const STICKY_HEAD = 'sticky top-0 z-10 bg-panel px-3 pb-1.5 font-medium'

/**
 * A row is a rounded bar, not a ruled table line — BC.Game's shape. The fill
 * alternates so the eye tracks across three columns without needing rules, and
 * the rounding is applied to the outer cells because `border-separate` is what
 * lets a <tr> read as a separate bar at all.
 */
function rowCell(zebra: boolean): string {
  return cn('px-3 py-3', zebra ? 'bg-transparent' : 'bg-elevated/60')
}

/** Tab A — the provably-fair surface: what ran, what it paid, what it committed to. */
function HistoryTable({ rounds }: { rounds: CrashRound[] }): ReactElement {
  return (
    <div className="flex flex-col gap-2">
      <div className="max-h-[60vh] overflow-y-auto">
        <table className="w-full border-separate border-spacing-y-1 text-left">
          <thead>
            {/* Sticky lives on the cells: `position: sticky` on a <tr> is not reliable. */}
            <tr className="text-[11px] text-muted">
              <th scope="col" className={STICKY_HEAD}>
                Game ID
              </th>
              <th scope="col" className={STICKY_HEAD}>
                Result
              </th>
              <th scope="col" className={cn(STICKY_HEAD, 'text-right')}>
                Hash
              </th>
            </tr>
          </thead>
          <tbody>
            {rounds.map((round, i) => (
              <HistoryRow key={round.roundIndex} round={round} zebra={i % 2 === 1} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function HistoryRow({ round, zebra }: { round: CrashRound; zebra: boolean }): ReactElement {
  const [copyStatus, setCopyStatus] = useState('')
  const tier = tierOf(round.crashPoint)
  const hash = round.hash
  const cell = rowCell(zebra)

  // Event handler, not render: the clipboard API is never touched while React
  // is building the tree.
  async function copyHash() {
    if (!hash) return
    try {
      await navigator.clipboard.writeText(hash)
      setCopyStatus('Copied')
    } catch {
      setCopyStatus('Copy failed')
    }
  }

  return (
    <tr>
      {/* The band's colour rides on the id, so the result column stays a plain
          figure — the reference reads the same way. */}
      <td className={cn(cell, 'rounded-l-lg')}>
        <span className="flex items-center gap-2">
          <span className={cn('size-2 shrink-0 rounded-full', TIER_DOT[tier])} aria-hidden />
          <span className="tabular text-xs text-muted">{round.roundIndex}</span>
          <span className="sr-only">{TIER_LABEL[tier]}</span>
        </span>
      </td>
      <td className={cell}>
        <span className="tabular text-xs font-semibold text-ink">
          {formatMultiplier(round.crashPoint)}
        </span>
      </td>
      <td className={cn(cell, 'rounded-r-lg')}>
        {hash ? (
          <span className="flex items-center justify-end gap-2">
            {/* Full value on hover; the copy button is the reliable route. */}
            <span title={hash} className="font-mono text-[11px] break-all text-muted">
              {truncateHash(hash)}
            </span>
            <button
              type="button"
              onClick={copyHash}
              aria-label={`Copy the hash for round #${round.roundIndex}`}
              className="shrink-0 rounded-md p-1 text-faint transition-colors hover:bg-elevated hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <Copy className="size-3" aria-hidden />
            </button>
            {copyStatus && <span role="status" className="text-[11px] text-muted">{copyStatus}</span>}
          </span>
        ) : (
          <span className="block text-right text-[11px] text-faint">Not published yet</span>
        )}
      </td>
    </tr>
  )
}

interface Bucket {
  count: number
  /** Longest consecutive run of rounds that landed in this bucket. */
  maxCombo: number
}

interface Analysis {
  total: number
  below: Bucket
  atOrAbove: Bucket
}

/**
 * Every number in the Analysis tab comes from here, and every one of them is
 * counted off the real `rounds` array — there is nothing modelled or assumed.
 *
 * Runs are measured in the order the rounds were PLAYED (ascending round index),
 * which is the opposite of the newest-first order the UI shows. A run is a
 * maximal stretch of consecutive rounds on the same side of the threshold.
 */
function analyse(rounds: CrashRound[], threshold: number): Analysis {
  const chronological = [...rounds].sort((a, b) => a.roundIndex - b.roundIndex)
  const below: Bucket = { count: 0, maxCombo: 0 }
  const atOrAbove: Bucket = { count: 0, maxCombo: 0 }

  let runLength = 0
  let runBelow = false

  for (const round of chronological) {
    const isBelow = round.crashPoint < threshold
    const bucket = isBelow ? below : atOrAbove
    bucket.count += 1
    runLength = runLength > 0 && isBelow === runBelow ? runLength + 1 : 1
    runBelow = isBelow
    if (runLength > bucket.maxCombo) bucket.maxCombo = runLength
  }

  return { total: chronological.length, below, atOrAbove }
}

function sharePercent(count: number, total: number): string {
  if (total === 0) return '0.00%'
  return `${((count / total) * 100).toFixed(2)}%`
}

/** Quick picks beside the input — the splits people actually check. */
const THRESHOLD_PRESETS = [1.5, 2, 5, 10]

/** Tab B — distribution of the rounds we actually have, split at a threshold the player picks. */
function AnalysisPanel({ rounds }: { rounds: CrashRound[] }): ReactElement {
  // The raw text is state so a half-typed "1." doesn't get rewritten under the
  // caret; the number used for maths is derived, and falls back while invalid.
  const [thresholdText, setThresholdText] = useState(DEFAULT_THRESHOLD.toFixed(2))
  const [page, setPage] = useState(0)

  const parsed = Number.parseFloat(thresholdText)
  const isValid = Number.isFinite(parsed) && parsed > 1
  const threshold = isValid ? parsed : DEFAULT_THRESHOLD

  const stats = useMemo(() => analyse(rounds, threshold), [rounds, threshold])

  const pageCount = Math.max(1, Math.ceil(rounds.length / CHIPS_PER_PAGE))
  // Clamped rather than reset in an effect: the live feed keeps changing
  // `rounds.length` underneath us, and a derived page can never point off the end.
  const safePage = Math.min(page, pageCount - 1)
  const start = safePage * CHIPS_PER_PAGE
  const pageRounds = rounds.slice(start, start + CHIPS_PER_PAGE)

  const thresholdLabel = formatMultiplier(threshold)

  return (
    <div className="flex flex-col gap-2.5">
      {/* THE CONTROL. The threshold is the only input on this tab, so it gets a
          card of its own, with presets for the splits people check most. */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <label className="flex items-center gap-2" htmlFor="crash-analysis-threshold">
            <span className="text-xs font-medium text-muted">Payout below</span>
            <span className="flex items-center rounded-lg border border-line bg-panel pr-2.5 transition-colors focus-within:border-brand/60">
              <input
                id="crash-analysis-threshold"
                type="number"
                min={1.01}
                step={0.01}
                inputMode="decimal"
                value={thresholdText}
                onChange={(event) => setThresholdText(event.target.value)}
                aria-describedby="crash-analysis-threshold-hint"
                className="tabular no-spin h-8 w-20 bg-transparent px-2.5 text-sm font-semibold text-ink outline-none"
              />
              <span className="text-xs text-faint">x</span>
            </span>
          </label>

          {/* `aria-pressed`, not a radio group: the input stays the source of
              truth and a preset is a shortcut to a value, not a mode. */}
          <div
            className="flex flex-wrap items-center gap-1"
            role="group"
            aria-label="Threshold presets"
          >
            {THRESHOLD_PRESETS.map((preset) => {
              const active = isValid && Math.abs(threshold - preset) < 1e-9
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setThresholdText(preset.toFixed(2))}
                  aria-pressed={active}
                  className={cn(
                    'tabular rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                    active
                      ? 'border-brand/45 bg-brand/15 text-brand'
                      : 'border-line-soft/60 bg-canvas/50 text-muted hover:border-line hover:text-ink',
                  )}
                >
                  {formatMultiplier(preset)}
                </button>
              )
            })}
          </div>
        </div>

        <p id="crash-analysis-threshold-hint" className="tabular text-[11px] text-faint">
          {isValid
            ? `Splitting ${stats.total} ${stats.total === 1 ? 'round' : 'rounds'} at ${thresholdLabel}`
            : `Enter a multiplier above 1.00x — showing ${thresholdLabel}`}
        </p>
      </div>

      {/* The two sides of the split: the same four figures the old table carried,
          with the share promoted to a headline instead of a cell among equals. */}
      <div className="overflow-hidden rounded-xl border border-line-soft bg-canvas/60">
        <table className="w-full text-center text-xs">
          <thead className="bg-[#122b4d] text-[11px] text-muted">
            <tr>
              {['Range', 'Chance', 'Count', 'Max Combo'].map((label) => (
                <th key={label} className="border-b border-line-soft px-1 py-2 font-semibold">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular text-ink/90">
            {[
              { label: `[1, ${threshold})`, bucket: stats.below, tone: 'text-orange' },
              { label: `[${threshold}, ∞)`, bucket: stats.atOrAbove, tone: 'text-brand' },
            ].map(({ label, bucket, tone }) => (
              <tr key={label} className="border-b border-line-soft/70 last:border-0">
                <td className={cn('py-2 font-semibold', tone)}>{label}</td>
                <td className="font-medium">
                  {stats.total ? ((bucket.count / stats.total) * 100).toFixed(2) : '0.00'}%
                </td>
                <td>{bucket.count}</td>
                <td>{bucket.maxCombo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {stats.total > 0 && (
        <div className="overflow-hidden rounded-xl border border-line-soft bg-canvas/60">
          <TrendBoard rounds={pageRounds} threshold={threshold} />

          <div className="flex items-center justify-between gap-2 border-t border-line-soft px-2.5 py-2">
            <p className="tabular min-w-0 truncate text-[11px] text-faint">
              {start + 1}–{start + pageRounds.length} of {rounds.length}
            </p>
            {pageCount > 1 && (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage(safePage - 1)}
                  disabled={safePage === 0}
                  aria-label="Previous page of rounds"
                  className={cn(ICON_BUTTON, 'size-7', iconButtonTone(false))}
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </button>
                <span className="tabular whitespace-nowrap px-1 text-[11px] text-muted">
                  {safePage + 1} / {pageCount}
                </span>
                <button
                  type="button"
                  onClick={() => setPage(safePage + 1)}
                  disabled={safePage >= pageCount - 1}
                  aria-label="Next page of rounds"
                  className={cn(ICON_BUTTON, 'size-7', iconButtonTone(false))}
                >
                  <ChevronRight className="size-4" aria-hidden />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* The bands the chips are coloured by, so the board stays self-explaining. */}
      <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-faint">
        {TIER_ORDER.map((tier) => (
          <li key={tier} className="flex items-center gap-1">
            <span className={cn('size-1.5 shrink-0 rounded-full', TIER_DOT[tier])} aria-hidden />
            <span className={cn('font-semibold', TIER_TEXT[tier])}>{TIER_LABEL[tier]}</span>
            <span className="tabular">{TIER_RANGE[tier]}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * One side of the split. The accent marks the side the threshold PAYS on, and it
 * is deliberately `info` rather than a band tone: a bucket is not a band — the
 * player moves the threshold, so borrowing green or orange here would claim a
 * meaning the figure does not have.
 */
function BucketCard({
  label,
  caption,
  bucket,
  total,
  accent = false,
}: {
  label: string
  caption: string
  bucket: Bucket
  total: number
  accent?: boolean
}): ReactElement {
  const share = total === 0 ? 0 : (bucket.count / total) * 100

  return (
    <li className="flex flex-col gap-2 rounded-card border border-line-soft bg-surface p-2.5">
      <span className="flex flex-col gap-0.5">
        <span className="tabular text-[11px] leading-none font-medium text-ink">{label}</span>
        <span className="text-[10px] leading-none text-faint">{caption}</span>
      </span>

      <span
        className={cn('tabular text-xl leading-none font-bold', accent ? 'text-info' : 'text-ink')}
      >
        {sharePercent(bucket.count, total)}
      </span>

      {/* The share again, as a length. An inline width is the one honest way to
          draw a percentage — there is no utility for an arbitrary fraction. */}
      <span className="block h-1 w-full overflow-hidden rounded-full bg-elevated" aria-hidden>
        <span
          className={cn('block h-full rounded-full', accent ? 'bg-info' : 'bg-muted')}
          style={{ width: `${share}%` }}
        />
      </span>

      <dl className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[11px]">
        <div className="flex items-baseline gap-1">
          <dt className="text-faint">Rounds</dt>
          <dd className="tabular font-semibold text-muted">{bucket.count}</dd>
        </div>
        <div className="flex items-baseline gap-1">
          <dt className="text-faint">Longest run</dt>
          <dd className="tabular font-semibold text-muted">{bucket.maxCombo}</dd>
        </div>
      </dl>
    </li>
  )
}
