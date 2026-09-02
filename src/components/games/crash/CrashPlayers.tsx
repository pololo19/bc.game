'use client'

import { useMemo, useState, type ReactElement } from 'react'
import { CoinIcon } from '@/components/art/Icons'
import { CURRENCIES, formatUsd, fromMinor, isCurrency, toMinor, toUsdMinor } from '@/lib/currencies'
import { isTrenballPick, trenballDisplayMultiplier, type TrenballPick } from '@/lib/games/trenball'
import { cn, formatMultiplier } from '@/lib/utils'

export interface CrashPlayerRow {
  username: string
  currency: string
  wager: string
  autoCashout: number | null
  cashedOutAt: number | null
  payout: string
  /**
   * The row is public but the name is not — render "Hidden" instead. Optional and
   * absent by default: the feed only sets it if the player bets anonymously, and a
   * missing flag always means "show the username", never "hide it".
   */
  anonymous?: boolean
}

/**
 * A Trenball colour bet on this round. Per the engine, `payout` and `won` mean
 * nothing until the round busts — the same crash point settles them — so both are
 * only read behind a `phase === 'crashed'` check below.
 */
export interface CrashTrenballRow {
  username: string
  currency: string
  wager: string
  /**
   * One of the four picks. Typed `string` rather than `TrenballPick` so a call site
   * holding a raw SSE payload still compiles; `isTrenballPick` narrows it here and
   * anything unrecognised falls back to a neutral chip instead of breaking the list.
   */
  pick: string
  payout: string
  won: boolean
  anonymous?: boolean
}

interface Props {
  players: CrashPlayerRow[]
  phase: 'betting' | 'running' | 'crashed'
  currentUsername?: string
  /** Trenball side bets on this round. Optional, so existing call sites still compile. */
  trenball?: CrashTrenballRow[]
}

type Tab = 'classic' | 'trenball'

/** Rows rendered before "Show More" is pressed. */
const COLLAPSED_ROWS = 12

/** Stable currency ordering for the per-currency breakdown. */
const CURRENCY_ORDER = new Map(CURRENCIES.map((c, i) => [c.code, i]))

/** Shown in place of the username on a row flagged anonymous. */
const HIDDEN_NAME = 'Hidden'

/** Module-level so the default prop keeps a stable identity across renders. */
const NO_TRENBALL: CrashTrenballRow[] = []

/**
 * Chip colours per pick, from the semantic palette: red/green take the loss/win
 * tokens, moon the violet accent, and crash the gold one — it is the 49.99x
 * long shot, not a loss, so `text-danger` would read wrong. Multipliers are never
 * written out here; `trenballDisplayMultiplier` derives them from the house edge.
 */
const PICK_STYLE: Record<TrenballPick, { label: string; chip: string }> = {
  crash: { label: 'Crash', chip: 'bg-gold/15 text-gold' },
  red: { label: 'Red', chip: 'bg-danger/15 text-danger' },
  green: { label: 'Green', chip: 'bg-brand/15 text-brand' },
  moon: { label: 'Moon', chip: 'bg-violet/15 text-violet' },
}

const TAB_IDS: Record<Tab, { tab: string; panel: string }> = {
  classic: { tab: 'crash-tab-classic', panel: 'crash-panel-classic' },
  trenball: { tab: 'crash-tab-trenball', panel: 'crash-panel-trenball' },
}

/**
 * Wagers arrive as decimal strings ("0.00042000"). `toMinor` converts one to exact
 * BigInt minor units with no float step anywhere. A string this build cannot parse,
 * or a currency it does not know, returns null so callers skip the row instead of
 * silently folding a 0 into a total.
 */
function wagerMinor(wager: string, currency: string): bigint | null {
  if (!isCurrency(currency)) return null
  try {
    return toMinor(wager)
  } catch {
    return null
  }
}

interface Totals {
  /** Per-currency subtotals in minor units — exact, the source of truth. */
  byCurrency: { code: string; minor: bigint }[]
  /** Indicative USD headline, in USD minor units. */
  usdMinor: bigint
  /** Rows excluded from the totals because they could not be parsed. */
  skipped: number
}

/**
 * TOTAL STAKED — the reference shows one dollar figure, but wagers here are in
 * mixed currencies. Chosen approach (unchanged from this file's original, now
 * shared by both tabs): total exactly per currency in BigInt minor units (no float
 * arithmetic on money), then convert each subtotal through `toUsdMinor` — i.e. the
 * `usdRate` route — for a single headline that is explicitly labelled approximate.
 * Reason: a per-currency-only readout needs six lines and does not fit the header,
 * while summing raw decimals across currencies would be an outright lie. The honest
 * compromise is an "≈" headline backed by the exact per-currency breakdown, which
 * is surfaced verbatim in the tooltip.
 */
function computeTotals(rows: readonly { currency: string; wager: string }[]): Totals {
  const subtotals = new Map<string, bigint>()
  let skipped = 0

  for (const row of rows) {
    const minor = wagerMinor(row.wager, row.currency)
    if (minor === null) {
      skipped++
      continue
    }
    subtotals.set(row.currency, (subtotals.get(row.currency) ?? 0n) + minor)
  }

  const byCurrency = [...subtotals.entries()]
    .map(([code, minor]) => ({ code, minor }))
    .sort((a, b) => (CURRENCY_ORDER.get(a.code) ?? 99) - (CURRENCY_ORDER.get(b.code) ?? 99))

  let usdMinor = 0n
  for (const { code, minor } of byCurrency) usdMinor += toUsdMinor(minor, code)

  return { byCurrency, usdMinor, skipped }
}

/**
 * Biggest bets first. Comparison uses the exact BigInt minor units parsed above
 * rather than parseFloat — same ordering, no float rounding at all. Either way this
 * value exists ONLY to order rows: the wager string itself is what gets displayed,
 * and every total is computed in BigInt.
 */
function sortByWager<T extends { currency: string; wager: string }>(
  rows: readonly T[],
  // Deterministic tiebreak keeps rows from shuffling on every SSE push.
  tiebreak: (a: T, b: T) => number,
): T[] {
  return rows
    .map((row) => ({ row, minor: wagerMinor(row.wager, row.currency) ?? 0n }))
    .sort((a, b) => {
      if (a.minor !== b.minor) return b.minor > a.minor ? 1 : -1
      return tiebreak(a.row, b.row)
    })
    .map((entry) => entry.row)
}

export function CrashPlayers({
  players,
  phase,
  currentUsername,
  trenball = NO_TRENBALL,
}: Props): ReactElement {
  const [tab, setTab] = useState<Tab>('classic')
  const [expanded, setExpanded] = useState(false)

  const crashed = phase === 'crashed'

  const cashedOutCount = useMemo(
    () => players.reduce((n, p) => (p.cashedOutAt !== null ? n + 1 : n), 0),
    [players],
  )

  /** Winning Trenball picks. Only meaningful once the round has crashed. */
  const wonCount = useMemo(() => trenball.reduce((n, b) => (b.won ? n + 1 : n), 0), [trenball])

  const classicTotals = useMemo(() => computeTotals(players), [players])
  const trenballTotals = useMemo(() => computeTotals(trenball), [trenball])
  const totals = tab === 'classic' ? classicTotals : trenballTotals

  const totalTitle = useMemo(() => {
    const heading = tab === 'classic' ? 'Classic' : 'Trenball'
    if (totals.byCurrency.length === 0) return `No ${heading} stake in this round yet`

    const lines = totals.byCurrency.map((t) => `${fromMinor(t.minor, t.code)} ${t.code}`)
    // Both modes stake the same round, so name the other one rather than let the
    // headline read as the whole round's money when it is only one tab's.
    const other = tab === 'classic' ? trenballTotals : classicTotals
    const roundLine =
      other.byCurrency.length > 0
        ? `\nRound total across both modes: ≈ ${formatUsd(totals.usdMinor + other.usdMinor)}`
        : ''
    const note =
      totals.skipped > 0 ? `\n${totals.skipped} bet(s) omitted: unrecognised amount` : ''

    return `Exact ${heading} totals this round:\n${lines.join('\n')}\n\nUSD figure is indicative only, converted at reference rates.${roundLine}${note}`
  }, [tab, totals, classicTotals, trenballTotals])

  const sortedPlayers = useMemo(
    () => sortByWager(players, (a, b) => a.username.localeCompare(b.username)),
    [players],
  )

  const sortedTrenball = useMemo(
    () =>
      sortByWager(
        trenball,
        // One player may hold several picks, so the name alone is not a stable
        // tiebreak — fall through to the pick.
        (a, b) => a.username.localeCompare(b.username) || a.pick.localeCompare(b.pick),
      ),
    [trenball],
  )

  const rowCount = tab === 'classic' ? sortedPlayers.length : sortedTrenball.length
  const hidden = Math.max(0, rowCount - COLLAPSED_ROWS)
  const visiblePlayers = expanded ? sortedPlayers : sortedPlayers.slice(0, COLLAPSED_ROWS)
  const visibleTrenball = expanded ? sortedTrenball : sortedTrenball.slice(0, COLLAPSED_ROWS)

  /** "Show More" belongs to the list it was opened on, so collapse when switching. */
  function selectTab(next: Tab): void {
    setTab(next)
    setExpanded(false)
  }

  // Classic counts cash-outs; Trenball settles all at once on the crash point, so
  // before the bust there is no fraction to show — just how many bets are riding.
  const counts =
    tab === 'classic'
      ? { text: `${cashedOutCount}/${players.length}`, title: 'Cashed out this round' }
      : crashed
        ? { text: `${wonCount}/${trenball.length}`, title: 'Winning picks, settled on the crash point' }
        : { text: `${trenball.length}`, title: 'Trenball picks settle when the round crashes' }

  const ids = TAB_IDS[tab]

  return (
    <section className="panel flex flex-col overflow-hidden">
      {/* Classic | Trenball ------------------------------------------------ */}
      <div role="tablist" aria-label="Bet mode" className="flex gap-4 border-b border-line-soft px-4">
        <ModeTab
          mode="classic"
          label="Classic"
          count={players.length}
          selected={tab === 'classic'}
          onSelect={selectTab}
        />
        <ModeTab
          mode="trenball"
          label="Trenball"
          count={trenball.length}
          selected={tab === 'trenball'}
          onSelect={selectTab}
        />
      </div>

      <div
        role="tabpanel"
        id={ids.panel}
        aria-labelledby={ids.tab}
        className="flex min-h-0 flex-col"
      >
        {/* Header ---------------------------------------------------------- */}
        <header className="flex items-center justify-between gap-3 border-b border-line-soft px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden
              className={cn(
                'size-2 shrink-0 rounded-full',
                crashed ? 'bg-faint' : 'animate-pulse bg-brand',
              )}
            />
            <h2 className="tabular truncate text-sm font-semibold text-ink" title={counts.title}>
              {counts.text} <span className="font-medium text-muted">Players</span>
            </h2>
          </div>
          <span
            title={totalTitle}
            className="tabular shrink-0 cursor-help text-sm font-semibold text-ink"
          >
            <span className="mr-0.5 text-muted" aria-hidden>
              ≈
            </span>
            {formatUsd(totals.usdMinor)}
            <span className="sr-only"> total staked, approximate</span>
          </span>
        </header>

        {/* Table ----------------------------------------------------------- */}
        <div className="max-h-80 min-h-0 overflow-y-auto">
          {tab === 'classic' ? (
            <table className="w-full text-sm">
              <caption className="sr-only">Classic bets in the current crash round</caption>
              <thead>
                <tr className="text-left text-xs text-faint">
                  <th scope="col" className="bg-panel sticky top-0 px-4 py-2 font-medium">
                    Player
                  </th>
                  <th scope="col" className="bg-panel sticky top-0 px-4 py-2 font-medium">
                    Cashout
                  </th>
                  <th scope="col" className="bg-panel sticky top-0 px-4 py-2 text-right font-medium">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {visiblePlayers.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-4 py-10 text-center text-xs text-faint">
                      No bets in this round yet.
                    </td>
                  </tr>
                )}

                {visiblePlayers.map((p) => {
                  const isMe = currentUsername !== undefined && p.username === currentUsername
                  // Local const so TS narrows `number | null` for the branch below.
                  const cashedAt = p.cashedOutAt
                  const lost = crashed && cashedAt === null

                  return (
                    <tr
                      key={p.username}
                      className={cn(
                        'border-t border-line-soft/60',
                        isMe ? 'bg-brand/10' : 'hover:bg-elevated/40',
                      )}
                    >
                      <td className="max-w-40 truncate px-4 py-2.5">
                        <PlayerName username={p.username} anonymous={p.anonymous} isMe={isMe} />
                      </td>

                      <td className="tabular px-4 py-2.5 font-medium">
                        {cashedAt !== null ? (
                          <span
                            className="text-brand"
                            title={`Cashed out for ${p.payout} ${p.currency}`}
                          >
                            {formatMultiplier(cashedAt)}
                          </span>
                        ) : lost ? (
                          /* Struck-through target reads as "aimed here, never got there".
                             An em-dash alone makes the strike invisible. */
                          <span
                            className="text-faint line-through decoration-danger/70"
                            title={
                              p.autoCashout !== null
                                ? `Auto cash out at ${formatMultiplier(p.autoCashout)} — the round crashed first`
                                : 'Did not cash out before the crash'
                            }
                          >
                            {p.autoCashout !== null ? formatMultiplier(p.autoCashout) : '—'}
                          </span>
                        ) : (
                          <span className="text-faint" title="Still in the round">
                            —
                          </span>
                        )}
                      </td>

                      <td className="tabular px-4 py-2.5 text-right">
                        <span
                          className={cn(
                            'inline-flex items-center justify-end gap-1.5',
                            lost ? 'text-faint' : 'text-muted',
                          )}
                        >
                          {p.wager}
                          <CoinIcon code={p.currency} className="size-4" />
                          <span className="sr-only">{p.currency}</span>
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm">
              <caption className="sr-only">Trenball colour bets in the current crash round</caption>
              <thead>
                <tr className="text-left text-xs text-faint">
                  <th scope="col" className="bg-panel sticky top-0 px-4 py-2 font-medium">
                    Player
                  </th>
                  <th scope="col" className="bg-panel sticky top-0 px-4 py-2 font-medium">
                    Pick
                  </th>
                  <th scope="col" className="bg-panel sticky top-0 px-4 py-2 font-medium">
                    Payout
                  </th>
                  <th scope="col" className="bg-panel sticky top-0 px-4 py-2 text-right font-medium">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleTrenball.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-xs text-faint">
                      No Trenball bets in this round yet.
                    </td>
                  </tr>
                )}

                {visibleTrenball.map((b) => {
                  const isMe = currentUsername !== undefined && b.username === currentUsername
                  // `won` is only settled once the round has crashed; before that a
                  // Trenball bet is neither won nor lost.
                  const lost = crashed && !b.won

                  return (
                    <tr
                      /* The engine keys Trenball bets by (user, pick), so the pair is
                         unique within a round even when one player backs several. */
                      key={`${b.username}:${b.pick}`}
                      className={cn(
                        'border-t border-line-soft/60',
                        isMe ? 'bg-brand/10' : 'hover:bg-elevated/40',
                      )}
                    >
                      <td className="max-w-40 truncate px-4 py-2.5">
                        <PlayerName username={b.username} anonymous={b.anonymous} isMe={isMe} />
                      </td>

                      <td className="px-4 py-2.5">
                        <PickChip pick={b.pick} />
                      </td>

                      <td className="tabular px-4 py-2.5 font-medium">
                        {!crashed ? (
                          <span className="text-faint" title="Settles when the round crashes">
                            —
                          </span>
                        ) : b.won ? (
                          <span className="text-brand" title={`Won ${b.payout} ${b.currency}`}>
                            +{b.payout}
                            <span className="sr-only"> {b.currency}</span>
                          </span>
                        ) : (
                          <span className="text-faint" title="This pick did not land">
                            0
                          </span>
                        )}
                      </td>

                      <td className="tabular px-4 py-2.5 text-right">
                        <span
                          className={cn(
                            'inline-flex items-center justify-end gap-1.5',
                            lost ? 'text-faint' : 'text-muted',
                          )}
                        >
                          {b.wager}
                          <CoinIcon code={b.currency} className="size-4" />
                          <span className="sr-only">{b.currency}</span>
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Show More ------------------------------------------------------- */}
        {hidden > 0 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="border-t border-line-soft py-2.5 text-xs font-semibold text-muted transition-colors hover:bg-elevated/40 hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
          >
            {expanded ? 'Show Less' : `Show More (${hidden})`}
          </button>
        )}
      </div>
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/*  Pieces                                                                      */
/* -------------------------------------------------------------------------- */

function ModeTab({
  mode,
  label,
  count,
  selected,
  onSelect,
}: {
  mode: Tab
  label: string
  count: number
  selected: boolean
  onSelect: (mode: Tab) => void
}): ReactElement {
  const ids = TAB_IDS[mode]
  return (
    <button
      type="button"
      role="tab"
      id={ids.tab}
      aria-selected={selected}
      aria-controls={ids.panel}
      onClick={() => onSelect(mode)}
      className={cn(
        'relative -mb-px flex items-center gap-1.5 border-b-2 py-3 text-sm transition-colors',
        selected
          ? 'border-brand font-semibold text-ink'
          : 'border-transparent font-medium text-muted hover:text-ink',
      )}
    >
      {label}
      <span
        className={cn(
          'tabular rounded-full px-1.5 py-0.5 text-[11px] font-semibold',
          selected ? 'bg-brand/15 text-brand' : 'bg-elevated text-faint',
        )}
      >
        {count}
      </span>
    </button>
  )
}

/**
 * The feed may withhold a name. "Hidden" replaces it, but the row still highlights
 * as yours when it is yours — you already know who you are, and losing the marker
 * would make your own anonymous bet impossible to find in the list.
 */
function PlayerName({
  username,
  anonymous,
  isMe,
}: {
  username: string
  anonymous?: boolean
  isMe: boolean
}): ReactElement {
  return (
    <>
      {anonymous === true ? (
        <span className="text-muted italic" title="This player bets anonymously">
          {HIDDEN_NAME}
        </span>
      ) : (
        <span className={cn(isMe ? 'font-semibold text-ink' : 'text-muted')}>{username}</span>
      )}
      {isMe && (
        <span className="ml-1.5 rounded bg-brand/20 px-1 py-0.5 text-[10px] font-semibold tracking-wide text-brand uppercase">
          You
        </span>
      )}
    </>
  )
}

function PickChip({ pick }: { pick: string }): ReactElement {
  if (!isTrenballPick(pick)) {
    // A pick this build does not know about still renders, just without a colour.
    return (
      <span className="bg-elevated inline-flex rounded px-1.5 py-0.5 text-[11px] font-semibold text-muted">
        {pick}
      </span>
    )
  }

  const { label, chip } = PICK_STYLE[pick]
  return (
    <span
      title={`${label} pays ${trenballDisplayMultiplier(pick)}x`}
      className={cn('inline-flex rounded px-1.5 py-0.5 text-[11px] font-semibold', chip)}
    >
      {label}
    </span>
  )
}
