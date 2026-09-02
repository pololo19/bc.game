'use client'

import { useCallback, useMemo, useState, type ReactElement } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Copy, History, LayoutGrid } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Tabs } from '@/components/ui/Tabs'
import { toast } from '@/store/toast'
import { cn, formatMultiplier } from '@/lib/utils'
import {
  CrashTrend,
  TIER_CHIP,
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

/** Rounds per page in the Analysis chip board. */
const CHIPS_PER_PAGE = 30

/** The split the Analysis tab opens on, and the fallback while the input is unparseable. */
const DEFAULT_THRESHOLD = 2

const ICON_BUTTON =
  'inline-flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ' +
  'disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent'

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
 * the History/Analysis modal, the grid opens the Trend popover.
 */
export function CrashHistory({ history }: { history: CrashHistoryEntry[] }): ReactElement {
  const [modalOpen, setModalOpen] = useState(false)
  const [trendOpen, setTrendOpen] = useState(false)

  // Newest first regardless of the order the round feed happens to send. Sorted
  // on a copy — `history` is a prop and stays untouched.
  const rounds = useMemo(
    () => [...history].sort((a, b) => b.roundIndex - a.roundIndex),
    [history],
  )

  const isEmpty = rounds.length === 0

  // Stable identities: both surfaces register their Escape listener against the
  // `onClose` they were handed, so a fresh closure each render would re-bind it
  // on every render.
  const closeModal = useCallback(() => setModalOpen(false), [])
  const closeTrend = useCallback(() => setTrendOpen(false), [])

  function openModal(): void {
    setModalOpen(true)
    setTrendOpen(false)
  }

  function toggleTrend(): void {
    setTrendOpen(!trendOpen)
  }

  return (
    <section aria-label="Round history" className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        {/*
         * `min-w-0` is load-bearing: a flex child defaults to `min-width: auto`,
         * which lets a long strip stretch the row and push the whole page into a
         * horizontal scroll. With it, overflow stays inside this container.
         */}
        <div className="min-w-0 flex-1">
          {isEmpty ? (
            <p className="py-1.5 text-xs text-faint">No rounds yet — the first result lands soon.</p>
          ) : (
            <div className="overflow-x-auto pb-1">
              <ol className="flex w-max gap-1.5">
                {rounds.map((round) => (
                  <li key={round.roundIndex}>
                    <RoundChip round={round} />
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        {/* `relative` anchors the Trend popover to this button pair. */}
        <div className="relative flex shrink-0 items-center gap-1 self-start pt-0.5">
          <button
            type="button"
            onClick={openModal}
            disabled={isEmpty}
            aria-label="Open round history and analysis"
            aria-haspopup="dialog"
            aria-expanded={modalOpen}
            className={cn(ICON_BUTTON, iconButtonTone(modalOpen))}
          >
            <History className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={toggleTrend}
            disabled={isEmpty}
            aria-label="Show the round trend chart"
            aria-haspopup="dialog"
            aria-expanded={trendOpen}
            className={cn(ICON_BUTTON, iconButtonTone(trendOpen))}
          >
            <LayoutGrid className="size-4" aria-hidden />
          </button>

          {trendOpen && !isEmpty && <CrashTrend history={rounds} onClose={closeTrend} />}
        </div>
      </div>

      <HistoryModal open={modalOpen} onClose={closeModal} rounds={rounds} />
    </section>
  )
}

/** One round in the strip: dim index above, band-coloured multiplier below. */
function RoundChip({ round }: { round: CrashHistoryEntry }): ReactElement {
  const tier = tierOf(round.crashPoint)
  return (
    <div
      title={`Round #${round.roundIndex} crashed at ${formatMultiplier(round.crashPoint)} · ${TIER_LABEL[tier]}`}
      className={cn(
        'flex min-w-16 flex-col items-center gap-0.5 rounded-lg border px-2.5 py-1.5',
        TIER_CHIP[tier],
      )}
    >
      <span className="tabular text-[10px] leading-none text-faint">#{round.roundIndex}</span>
      <span className="flex items-center gap-1 leading-none">
        <span className={cn('size-1.5 shrink-0 rounded-full', TIER_DOT[tier])} aria-hidden />
        <span className={cn('tabular text-xs font-bold', TIER_TEXT[tier])}>
          {formatMultiplier(round.crashPoint)}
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
 * The clock button's surface. `Modal` already gives us `role="dialog"`,
 * `aria-modal`, an `aria-label` from `title`, Escape-to-close, backdrop-click
 * -to-close and a body scroll lock, so this only supplies the two tabs.
 */
function HistoryModal({
  open,
  onClose,
  rounds,
}: {
  open: boolean
  onClose: () => void
  rounds: CrashRound[]
}): ReactElement {
  const [tab, setTab] = useState<ModalTab>('history')

  return (
    <Modal open={open} onClose={onClose} title="Round history" className="max-w-2xl">
      <Tabs options={TAB_OPTIONS} value={tab} onChange={setTab} size="sm" />
      <div role="tabpanel" aria-label={tab === 'history' ? 'History' : 'Analysis'} className="mt-3">
        {tab === 'history' ? <HistoryTable rounds={rounds} /> : <AnalysisPanel rounds={rounds} />}
      </div>
    </Modal>
  )
}

/**
 * A hash is 64 hex characters; showing the head and tail is enough to eyeball a
 * match, and the full value is one hover (or one copy) away.
 */
function truncateHash(hash: string): string {
  return hash.length <= 20 ? hash : `${hash.slice(0, 10)}…${hash.slice(-6)}`
}

const STICKY_HEAD = 'sticky top-0 z-10 bg-elevated px-3 py-2 font-medium'

/** Tab A — the provably-fair surface: what ran, what it paid, what it committed to. */
function HistoryTable({ rounds }: { rounds: CrashRound[] }): ReactElement {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[11px] leading-relaxed text-muted">
        Every round&rsquo;s hash is published before the round runs. Copy any hash below and check
        it on the{' '}
        <Link href="/fairness" className="font-medium text-brand hover:underline">
          fairness page
        </Link>{' '}
        to prove that result was fixed before anyone bet on it.
      </p>

      <div className="max-h-[52vh] overflow-y-auto rounded-card border border-line-soft">
        <table className="w-full border-collapse text-left">
          <thead>
            {/* Sticky lives on the cells: `position: sticky` on a <tr> is not reliable. */}
            <tr className="text-[11px] text-muted">
              <th scope="col" className={STICKY_HEAD}>
                Game ID
              </th>
              <th scope="col" className={STICKY_HEAD}>
                Result
              </th>
              <th scope="col" className={STICKY_HEAD}>
                Hash
              </th>
            </tr>
          </thead>
          <tbody>
            {rounds.map((round) => (
              <HistoryRow key={round.roundIndex} round={round} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function HistoryRow({ round }: { round: CrashRound }): ReactElement {
  const tier = tierOf(round.crashPoint)
  const hash = round.hash

  // Event handler, not render: the clipboard API is never touched while React
  // is building the tree.
  function copyHash(): void {
    if (!hash) return
    void navigator.clipboard?.writeText(hash)
    toast.success(`Round #${round.roundIndex} hash copied`)
  }

  return (
    <tr className="border-t border-line-soft">
      <td className="tabular px-3 py-2 text-xs text-muted">#{round.roundIndex}</td>
      <td className="px-3 py-2">
        <span className="flex items-center gap-1.5">
          <span className={cn('size-2 shrink-0 rounded-full', TIER_DOT[tier])} aria-hidden />
          <span className={cn('tabular text-xs font-semibold', TIER_TEXT[tier])}>
            {formatMultiplier(round.crashPoint)}
          </span>
          <span className="text-[10px] text-faint">{TIER_LABEL[tier]}</span>
        </span>
      </td>
      <td className="px-3 py-2">
        {hash ? (
          <span className="flex items-center gap-2">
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
          </span>
        ) : (
          <span className="text-[11px] text-faint">Not published yet</span>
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
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <label className="block" htmlFor="crash-analysis-threshold">
          <span className="mb-1 block text-xs font-medium text-muted">Payout threshold</span>
          <span className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 focus-within:border-brand/60">
            <input
              id="crash-analysis-threshold"
              type="number"
              min={1.01}
              step={0.01}
              inputMode="decimal"
              value={thresholdText}
              onChange={(event) => setThresholdText(event.target.value)}
              aria-describedby="crash-analysis-threshold-hint"
              className="tabular no-spin h-9 w-24 bg-transparent text-sm text-ink outline-none"
            />
            <span className="text-xs text-faint">x</span>
          </span>
        </label>
        <p id="crash-analysis-threshold-hint" className="tabular text-[11px] text-faint">
          {isValid
            ? `Splitting ${stats.total} ${stats.total === 1 ? 'round' : 'rounds'} at ${thresholdLabel}`
            : `Enter a multiplier above 1.00x — showing ${thresholdLabel}`}
        </p>
      </div>

      <div className="overflow-x-auto rounded-card border border-line-soft">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-elevated text-[11px] text-muted">
              <th scope="col" className="px-3 py-2 font-medium">
                Range
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Chance
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Count
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Max Combo
              </th>
            </tr>
          </thead>
          <tbody className="tabular text-xs">
            <BucketRow range={`[1.00x, ${thresholdLabel})`} bucket={stats.below} total={stats.total} />
            <BucketRow range={`[${thresholdLabel}, ∞)`} bucket={stats.atOrAbove} total={stats.total} />
          </tbody>
        </table>
      </div>

      {/*
       * The honest line. A streak table is exactly the thing that invites the
       * gambler's fallacy, and /responsible says the same in full.
       */}
      <p className="rounded-card border border-line-soft bg-surface px-3 py-2 text-[11px] leading-relaxed text-muted">
        <span className="font-semibold text-ink">Past results do not affect future rounds.</span>{' '}
        Every round draws from its own independently committed seed, so a long combo on either
        side makes the other side no more likely — the chances above describe rounds that have
        already settled, not the next one.{' '}
        <Link href="/responsible" className="font-medium text-brand hover:underline">
          More on this
        </Link>
        .
      </p>

      {stats.total > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="grid grid-cols-2 gap-x-2 text-[11px] font-medium text-muted">
            <span className="text-right">Under {thresholdLabel}</span>
            <span>{thresholdLabel} and above</span>
          </div>

          {/*
           * Column position = bucket, colour = the round's own band. Consecutive
           * rounds stack vertically, so a combo reads as a solid run down one side.
           */}
          <ol className="grid grid-cols-2 gap-x-2 gap-y-0.5">
            {pageRounds.map((round) => {
              const tier = tierOf(round.crashPoint)
              const isBelow = round.crashPoint < threshold
              return (
                <li
                  key={round.roundIndex}
                  className={cn('flex', isBelow ? 'col-start-1 justify-end' : 'col-start-2')}
                >
                  <span
                    title={`Round #${round.roundIndex} · ${formatMultiplier(round.crashPoint)}`}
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
                </li>
              )
            })}
          </ol>

          <div className="flex items-center justify-between gap-2 pt-1">
            <p className="tabular text-[11px] text-faint">
              Rounds {start + 1}–{start + pageRounds.length} of {rounds.length}, newest first
            </p>
            {pageCount > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage(safePage - 1)}
                  disabled={safePage === 0}
                  aria-label="Previous page of rounds"
                  className={cn(ICON_BUTTON, 'size-7', iconButtonTone(false))}
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </button>
                <span className="tabular text-[11px] text-muted">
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
 * One side of the split. Deliberately uncoloured: the threshold is the player's
 * to move, so a bucket is not a band and must not borrow a band's colour.
 */
function BucketRow({
  range,
  bucket,
  total,
}: {
  range: string
  bucket: Bucket
  total: number
}): ReactElement {
  return (
    <tr className="border-t border-line-soft">
      <td className="px-3 py-2 font-medium text-ink">{range}</td>
      <td className="px-3 py-2 text-muted">{sharePercent(bucket.count, total)}</td>
      <td className="px-3 py-2 text-muted">{bucket.count}</td>
      <td className="px-3 py-2 text-muted">{bucket.maxCombo}</td>
    </tr>
  )
}
