'use client'

import { useMemo, useState, type ReactElement } from 'react'
import { Users, Dice5 } from 'lucide-react'
import { CoinIcon } from '@/components/art/Icons'
import type { CrashMode } from './mode'
import { CURRENCIES, formatUsd, fromMinor, isCurrency, toMinor, toUsdMinor } from '@/lib/currencies'
import {
  TRENBALL_PICK_SIDE,
  TRENBALL_SIDES,
  isTrenballPick,
  type TrenballPick,
  type TrenballSide,
} from '@/lib/games/trenball'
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
  /**
   * Which market to list. Controlled by `CrashGame`, because the same switch
   * also changes the bet board under the chart — a tab bar of this list's own
   * could put the two out of step. See `./mode`.
   */
  mode: CrashMode
  players: CrashPlayerRow[]
  phase: 'betting' | 'running' | 'crashed'
  currentUsername?: string
  /** Trenball side bets on this round. Optional, so existing call sites still compile. */
  trenball?: CrashTrenballRow[]
}

/** All rows stay in the scroller — use the panel scrollbar instead of "Show More". */
const COLLAPSED_ROWS = Number.MAX_SAFE_INTEGER

/** Stable currency ordering for the per-currency breakdown. */
const CURRENCY_ORDER = new Map(CURRENCIES.map((c, i) => [c.code, i]))

/** Shown in place of the username on a row flagged anonymous. */
const HIDDEN_NAME = 'Hidden'

/** Module-level so the default prop keeps a stable identity across renders. */
const NO_TRENBALL: CrashTrenballRow[] = []

/**
 * Which pick a row backed, shown as a bullet before the name. Red/green take the
 * loss/win tokens, moon the violet accent, and crash the gold one — it is the
 * 49.99x long shot, not a loss, so `bg-danger` would read wrong.
 */
const PICK_STYLE: Record<TrenballPick, { label: string; dot: string }> = {
  crash: { label: 'Crash', dot: 'bg-gold' },
  red: { label: 'Red', dot: 'bg-danger' },
  green: { label: 'Green', dot: 'bg-brand' },
  moon: { label: 'Moon', dot: 'bg-violet' },
}

/** Side tone: the bar, and nothing else, is painted with it. */
const SIDE_TONE: Record<TrenballSide, { label: string; bar: string; text: string }> = {
  bear: { label: 'Bear', bar: 'from-danger/30 to-danger/10', text: 'text-danger' },
  bull: { label: 'Bull', bar: 'from-brand/30 to-brand/10', text: 'text-brand' },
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
  mode,
  players,
  phase,
  currentUsername,
  trenball = NO_TRENBALL,
}: Props): ReactElement {
  /**
   * "Show More" belongs to the list it was opened on, so what is stored is WHICH
   * list is expanded, not a bare boolean. Switching market therefore collapses
   * the one you arrive at, and does it during render — no effect to reset.
   */
  const [expandedMode, setExpandedMode] = useState<CrashMode | null>(null)
  const expanded = expandedMode === mode

  const crashed = phase === 'crashed'
  const heading = mode === 'classic' ? 'Classic' : 'Trenball'

  const cashedOutCount = useMemo(
    () => players.reduce((n, p) => (p.cashedOutAt !== null ? n + 1 : n), 0),
    [players],
  )

  const classicTotals = useMemo(() => computeTotals(players), [players])
  const trenballTotals = useMemo(() => computeTotals(trenball), [trenball])
  const totals = mode === 'classic' ? classicTotals : trenballTotals

  const totalTitle = useMemo(() => {
    if (totals.byCurrency.length === 0) return `No ${heading} stake in this round yet`

    const lines = totals.byCurrency.map((t) => `${fromMinor(t.minor, t.code)} ${t.code}`)
    // Both markets stake the same round, so name the other one rather than let
    // the headline read as the whole round's money when it is only one list's.
    const other = mode === 'classic' ? trenballTotals : classicTotals
    const roundLine =
      other.byCurrency.length > 0
        ? `\nRound total across both modes: ≈ ${formatUsd(totals.usdMinor + other.usdMinor)}`
        : ''
    const note =
      totals.skipped > 0 ? `\n${totals.skipped} bet(s) omitted: unrecognised amount` : ''

    return `Exact ${heading} totals this round:\n${lines.join('\n')}\n\nUSD figure is indicative only, converted at reference rates.${roundLine}${note}`
  }, [heading, mode, totals, classicTotals, trenballTotals])

  const sortedPlayers = useMemo(() => {
    const ordered = sortByWager(players, (a, b) => a.username.localeCompare(b.username))
    if (!currentUsername) return ordered
    const mine = ordered.filter((p) => p.username === currentUsername)
    if (mine.length === 0) return ordered
    return [...mine, ...ordered.filter((p) => p.username !== currentUsername)]
  }, [players, currentUsername])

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

  /**
   * Trenball splits by SIDE, so the collapse does too: each column shows its own
   * first `COLLAPSED_ROWS`, and "Show More" counts what both are holding back.
   * Collapsing the combined list instead would let a busy bull side push every
   * bear bet out of sight.
   */
  const bySide = useMemo(() => {
    const columns: Record<TrenballSide, CrashTrenballRow[]> = { bear: [], bull: [] }
    for (const bet of sortedTrenball) {
      // An unrecognised pick has no side to file under; it is already excluded
      // from the picks the board can price, so it drops out here too.
      if (isTrenballPick(bet.pick)) columns[TRENBALL_PICK_SIDE[bet.pick]].push(bet)
    }
    // The signed-in player's own picks stay at the top of their column. Stake
    // order is kept inside that group and among everyone else.
    if (currentUsername) {
      for (const side of TRENBALL_SIDES) {
        const mine: CrashTrenballRow[] = []
        const rest: CrashTrenballRow[] = []
        for (const row of columns[side]) {
          if (row.username === currentUsername) mine.push(row)
          else rest.push(row)
        }
        if (mine.length > 0) columns[side] = [...mine, ...rest]
      }
    }
    return columns
  }, [sortedTrenball, currentUsername])

  const visibleBySide = useMemo(
    () => ({
      bear: expanded ? bySide.bear : bySide.bear.slice(0, COLLAPSED_ROWS),
      bull: expanded ? bySide.bull : bySide.bull.slice(0, COLLAPSED_ROWS),
    }),
    [bySide, expanded],
  )

  const sideTotals = useMemo(
    () => ({ bear: computeTotals(bySide.bear), bull: computeTotals(bySide.bull) }),
    [bySide],
  )

  const hidden =
    mode === 'classic'
      ? Math.max(0, sortedPlayers.length - COLLAPSED_ROWS)
      : Math.max(0, bySide.bear.length - COLLAPSED_ROWS) +
        Math.max(0, bySide.bull.length - COLLAPSED_ROWS)

  const visiblePlayers = expanded ? sortedPlayers : sortedPlayers.slice(0, COLLAPSED_ROWS)

  const counts = { text: `${cashedOutCount}/${players.length}`, title: 'Cashed out this round' }

  return (
    /*
      No tab bar of its own: which market this lists is `mode`, and the control
      that sets it sits above this panel in `CrashGame`, where it also switches
      the bet board. The label carries the market name for screen readers, which
      is what that bar used to do.
    */
    <section
      aria-label={`${heading} bets in this round`}
      className="panel flex flex-col overflow-hidden lg:min-h-0 lg:flex-1"
    >
      <div className="flex min-h-0 flex-col lg:flex-1">
        {/*
          Header --------------------------------------------------------------
          Trenball gets the two side bars instead of one headline: a single
          "N players / $X" total says nothing about the thing that actually
          matters here, which is how the money is split between them.
        */}
        {mode === 'trenball' ? (
          <div className="border-b border-line-soft px-3 py-3.5">
            <div className="grid grid-cols-2 gap-3">
              {TRENBALL_SIDES.map((side) => (
                <SideTotal
                  key={side}
                  side={side}
                  count={bySide[side].length}
                  usdMinor={sideTotals[side].usdMinor}
                />
              ))}
            </div>
          </div>
        ) : (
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
        )}

        {/*
          Table -------------------------------------------------------------
          Fixed max height + always-on thin scrollbar so a 50+ player board
          stays scrollable beside the chart instead of stretching the page.
        */}
        <div className="crash-players-scroll min-h-0 max-h-[min(28rem,55vh)] overflow-y-auto lg:max-h-[min(36rem,70vh)]">
          {mode === 'classic' ? (
            <table className="w-full table-fixed text-sm">
              <caption className="sr-only">Classic bets in the current crash round</caption>
              <colgroup>
                <col className="w-[42%]" />
                <col className="w-[22%]" />
                <col className="w-[36%]" />
              </colgroup>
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
                    <td colSpan={3} className="px-4 py-16 text-center text-sm text-faint">
                      <Dice5 className="mx-auto mb-5 size-12 text-muted/25" strokeWidth={1.25} aria-hidden />
                      <p>No bets in this round yet.</p>
                      <p className="mt-2 text-xs">Be the first to place a bet!</p>
                    </td>
                  </tr>
                )}

                {visiblePlayers.map((p) => {
                  const isMe = currentUsername !== undefined && p.username === currentUsername
                  // Local const so TS narrows `number | null` for the branch below.
                  const cashedAt = p.cashedOutAt
                  const lost = crashed && cashedAt === null
                  const minor = wagerMinor(p.wager, p.currency)
                  const usd = minor === null ? null : toUsdMinor(minor, p.currency)
                  const amountLabel = usd === null ? p.wager : formatUsd(usd)

                  return (
                    <tr
                      key={p.username}
                      className={cn(
                        'border-t border-line-soft/60',
                        isMe ? 'bg-brand/10' : 'hover:bg-elevated/40',
                      )}
                    >
                      <td className="px-4 py-2.5">
                        <div className="min-w-0 truncate" title={p.anonymous ? 'Hidden' : p.username}>
                          <PlayerName username={p.username} anonymous={p.anonymous} isMe={isMe} />
                        </div>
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
                          <span className="text-faint" title="Did not cash out before the crash">
                            —
                          </span>
                        ) : (
                          <span className="text-faint" title="Still in the round">
                            —
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-2.5 text-right">
                        <div
                          className={cn(
                            'flex min-w-0 items-center justify-end gap-1.5 font-semibold',
                            lost ? 'text-faint' : 'text-ink',
                          )}
                          title={`${amountLabel} · ${p.wager} ${p.currency}`}
                        >
                          <span className="tabular min-w-0 truncate">{amountLabel}</span>
                          <CoinIcon code={p.currency} className="size-4 shrink-0" />
                          <span className="sr-only">{p.currency}</span>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ) : (
            /*
              TRENBALL — two columns, bear and bull, the way the market itself
              splits. A player backs a SIDE, so a single flat table of four
              picks made you do the grouping in your head; this puts each bet
              under the half it is betting on and totals the two above.
            */
            <div className="grid grid-cols-2 gap-4 px-3 pt-1 pb-3">
              {TRENBALL_SIDES.map((side) => (
                <SideColumn
                  key={side}
                  side={side}
                  rows={visibleBySide[side]}
                  crashed={crashed}
                  currentUsername={currentUsername}
                />
              ))}
            </div>
          )}
        </div>

        {/* Show More ------------------------------------------------------- */}
        {hidden > 0 && (
          <button
            type="button"
            onClick={() => setExpandedMode(expanded ? null : mode)}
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

/**
 * The feed may withhold a name. "Hidden" replaces it. Your own row still uses
 * the brighter name style so it stays easy to spot.
 */
function PlayerName({
  username,
  anonymous,
  isMe,
  prominent = false,
  letters,
}: {
  username: string
  anonymous?: boolean
  isMe: boolean
  /** Trenball rows use the brighter body color so the name isn't washed out. */
  prominent?: boolean
  /** Visible characters. The full name stays on the row tooltip. */
  letters?: number
}): ReactElement {
  const shown =
    letters !== undefined && username.length > letters ? `${username.slice(0, letters)}...` : username
  return (
    <>
      {anonymous === true ? (
        <span className={cn('italic', prominent ? 'text-ink/80' : 'text-muted')} title="This player bets anonymously">
          {HIDDEN_NAME}
        </span>
      ) : (
        <span
          className={cn(
            'block truncate',
            isMe ? 'font-semibold text-ink' : prominent ? 'font-medium text-ink' : 'text-muted',
          )}
          title={username}
        >
          {shown}
        </span>
      )}
    </>
  )
}

/** One side's headline: who is on it, and for how much. */
function SideTotal({
  side,
  count,
  usdMinor,
}: {
  side: TrenballSide
  count: number
  usdMinor: bigint
}): ReactElement {
  const tone = SIDE_TONE[side]
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-2 rounded-2xl bg-gradient-to-r px-3 py-2.5',
        tone.bar,
      )}
    >
      <span className={cn('tabular flex items-center gap-1.5 text-sm font-semibold', tone.text)}>
        <Users className="size-4" aria-hidden />
        {count}
        <span className="sr-only"> bets on the {tone.label.toLowerCase()} side</span>
      </span>
      <span
        className={cn('tabular text-base font-bold tracking-tight', tone.text)}
        title={`Combined ${tone.label.toLowerCase()} stake this round, converted to USD at reference rates.`}
      >
        {formatUsd(usdMinor)}
      </span>
    </div>
  )
}

/** One half of the Trenball list. Header stays put while the rows scroll under it. */
function SideColumn({
  side,
  rows,
  crashed,
  currentUsername,
}: {
  side: TrenballSide
  rows: CrashTrenballRow[]
  crashed: boolean
  currentUsername?: string
}): ReactElement {
  const label = SIDE_TONE[side].label

  return (
    <div className="min-w-0">
      <div className="bg-panel sticky top-0 z-10 flex items-center justify-between gap-3 px-2.5 pt-3 pb-2 text-sm font-medium text-muted">
        <span>Player</span>
        <span>Bet</span>
      </div>

      {rows.length === 0 ? (
        <p className="px-2 py-10 text-center text-sm text-faint">
          No {label.toLowerCase()} bets yet.
        </p>
      ) : (
        <ul aria-label={`${label} bets`} className="flex flex-col gap-1">
          {rows.map((bet) => (
            /* The engine keys Trenball bets by (user, pick), so the pair is
               unique within a round even when one player backs several. */
            <SideRow
              key={`${bet.username}:${bet.pick}`}
              bet={bet}
              crashed={crashed}
              isMe={currentUsername !== undefined && bet.username === currentUsername}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * One bet. The stake is shown in USD because the two columns mix currencies and
 * a column of raw amounts across six of them cannot be compared by eye; the
 * exact figure stays one hover away, and the coin says which currency it is.
 */
function SideRow({
  bet,
  crashed,
  isMe,
}: {
  bet: CrashTrenballRow
  crashed: boolean
  isMe: boolean
}): ReactElement {
  const minor = wagerMinor(bet.wager, bet.currency)
  const usd = minor === null ? null : toUsdMinor(minor, bet.currency)
  // `won` is only settled once the round has crashed; before that a Trenball
  // bet is neither won nor lost.
  const won = crashed && bet.won
  const pick = isTrenballPick(bet.pick) ? PICK_STYLE[bet.pick] : null

  return (
    <li
      title={`${bet.username} backed ${pick?.label ?? bet.pick} for ${bet.wager} ${bet.currency}`}
      className={cn(
        'flex items-center justify-between gap-3 rounded-xl px-2.5 py-2',
        isMe ? 'bg-brand/15' : 'hover:bg-elevated/50',
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span
          className={cn('size-2.5 shrink-0 rounded-full', pick ? pick.dot : 'bg-faint')}
          aria-hidden
        />
        <span className="min-w-0 text-sm leading-5 font-medium text-ink">
          <PlayerName username={bet.username} anonymous={bet.anonymous} isMe={isMe} prominent letters={6} />
        </span>
        <span className="sr-only">backed {pick?.label ?? bet.pick}</span>
      </span>

      <span className="tabular flex shrink-0 items-center gap-1.5 text-sm leading-5">
        <span className={cn('font-semibold', won ? 'text-brand' : 'text-ink')}>
          {usd === null ? bet.wager : formatUsd(usd)}
        </span>
        <CoinIcon code={bet.currency} className="size-[18px]" />
        <span className="sr-only">{bet.currency}</span>
      </span>
    </li>
  )
}
