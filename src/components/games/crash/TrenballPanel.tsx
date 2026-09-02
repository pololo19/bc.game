'use client'

import { useMemo, useState, type ReactElement } from 'react'
import { Check, Info, Lock, TrendingDown, TrendingUp, Users } from 'lucide-react'
import { CoinIcon } from '@/components/art/Icons'
import { Button } from '@/components/ui/Button'
import {
  TRENBALL_CRASH_UNDER,
  TRENBALL_GREEN_AT,
  TRENBALL_MOON_AT,
  TRENBALL_PICKS,
  trenballDisplayMultiplier,
  trenballMultiplier,
  trenballPayout,
  type TrenballPick,
} from '@/lib/games/trenball'
import {
  CURRENCIES,
  formatUsd,
  fromMinor,
  isCurrency,
  toMinor,
  toUsdMinor,
} from '@/lib/currencies'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'

/*
 * TRENBALL — the colour side bet on a crash round.
 *
 * FOUR picks, not three, and they deliberately OVERLAP: a 1.00x bust wins both
 * `crash` and `red`, a 12x round wins both `green` and `moon`. Every price,
 * label and threshold on this surface is read out of `@/lib/games/trenball`,
 * which derives them from HOUSE_EDGE — nothing numeric is written into the JSX,
 * so the buttons cannot drift away from what the engine actually pays.
 *
 * Money rule: stakes are parsed straight to BigInt minor units and every sum,
 * comparison and preview is done there. No float touches an amount.
 */

/** Re-exported rather than restated: one definition of the union, in the engine. */
export type { TrenballPick }

export interface TrenballBetRequest {
  stake: string
  pick: TrenballPick
}

type Phase = 'betting' | 'running' | 'crashed'

/** The two halves of the market. Bear = crash + red, bull = green + moon. */
type Side = 'bear' | 'bull'

interface Props {
  phase: Phase
  myPicks: { pick: TrenballPick; wager: string }[]
  totals: Record<TrenballPick, { count: number; staked: string }>
  bets: { username: string; currency: string; wager: string; pick: TrenballPick }[]
  busy: boolean
  onBet: (req: TrenballBetRequest) => Promise<boolean>
}

/* ------------------------------------------------------------------ picks   */

const PICK_LABEL: Record<TrenballPick, string> = {
  crash: 'Crash',
  red: 'Red',
  green: 'Green',
  moon: 'Moon',
}

const PICK_SIDE: Record<TrenballPick, Side> = {
  crash: 'bear',
  red: 'bear',
  green: 'bull',
  moon: 'bull',
}

/**
 * COLOURS. The reference paints crash red, red orange, green green and moon
 * yellow — four hues, but the palette in globals.css ships exactly one yellow
 * (`--color-gold`) and no orange at all. Rather than hardcode a hex (which would
 * not repaint under `html[data-theme='light']`), `red` is mixed from the two
 * tokens it sits between: gold and danger. That keeps the ramp
 * red → orange → … → yellow intact, and every value still resolves through the
 * theme variables, so the whole strip re-derives itself in light mode.
 */
const PICK_TONE: Record<TrenballPick, string> = {
  crash: 'var(--color-danger)',
  red: 'color-mix(in srgb, var(--color-gold) 55%, var(--color-danger))',
  green: 'var(--color-brand)',
  moon: 'var(--color-gold)',
}

const SIDE_TONE: Record<Side, string> = {
  bear: 'var(--color-danger)',
  bull: 'var(--color-brand)',
}

const SIDE_LABEL: Record<Side, string> = { bear: 'Bear', bull: 'Bull' }

const SIDE_PICKS: Record<Side, TrenballPick[]> = {
  bear: TRENBALL_PICKS.filter((p) => PICK_SIDE[p] === 'bear'),
  bull: TRENBALL_PICKS.filter((p) => PICK_SIDE[p] === 'bull'),
}

/**
 * Plain-English win condition per pick, with the thresholds pulled from the
 * engine so a change to TRENBALL_GREEN_AT rewrites this copy for free.
 */
const PICK_WINS: Record<TrenballPick, string> = {
  crash: `the round busts instantly — a crash point under ${TRENBALL_CRASH_UNDER.toFixed(2)}x`,
  red: `the round crashes under ${TRENBALL_GREEN_AT.toFixed(2)}x`,
  green: `the round reaches ${TRENBALL_GREEN_AT.toFixed(2)}x`,
  moon: `the round reaches ${TRENBALL_MOON_AT.toFixed(2)}x`,
}

/** Rows shown per column before "Show More" is pressed. */
const COLLAPSED_ROWS = 6

/** A tone at partial strength — used for tinted fills, borders and rings. */
function tint(tone: string, percent: number): string {
  return `color-mix(in srgb, ${tone} ${percent}%, transparent)`
}

/* ------------------------------------------------------------------ parsing */

/** Decimal string → minor units, or null for anything unusable. Never throws. */
function parseMinor(text: string): bigint | null {
  const trimmed = text.trim()
  if (trimmed === '' || trimmed === '.') return null
  try {
    const value = toMinor(trimmed)
    return value < 0n ? null : value
  } catch {
    return null
  }
}

/**
 * A bet's stake in USD minor units, used only to order rows. Mixed currencies
 * sit in one column, so raw minor units would rank 0.001 BTC below 5 DOGE.
 */
function usdMinorOf(wager: string, currency: string): bigint {
  if (!isCurrency(currency)) return 0n
  const minor = parseMinor(wager)
  if (minor === null) return 0n
  return toUsdMinor(minor, currency)
}

/* ------------------------------------------------------------------ panel   */

export function TrenballPanel({
  phase,
  myPicks,
  totals,
  bets,
  busy,
  onBet,
}: Props): ReactElement {
  const { user, balances, currency, openAuth } = useSession()
  const [stake, setStake] = useState('1')
  const [pending, setPending] = useState<TrenballPick | null>(null)
  const [expanded, setExpanded] = useState(false)

  const config = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0]
  const balanceMinor = parseMinor(balances[currency] ?? '0') ?? 0n
  const stakeMinor = parseMinor(stake)
  const overBalance = stakeMinor !== null && stakeMinor > balanceMinor
  const stakeUsable = stakeMinor !== null && stakeMinor > 0n

  /** Which picks this player already holds, and for how much. One bet per pick. */
  const backed = useMemo(() => {
    const map = new Map<TrenballPick, string>()
    for (const entry of myPicks) map.set(entry.pick, entry.wager)
    return map
  }, [myPicks])

  /**
   * Side summaries. `staked` arrives already normalised to USD display units by
   * the engine, so the two picks on a side add exactly once parsed to minor
   * units — no float, and no cross-currency guesswork happening here.
   */
  const summary = useMemo(() => {
    function fold(side: Side) {
      let count = 0
      let usdMinor = 0n
      for (const pick of SIDE_PICKS[side]) {
        const total = totals[pick]
        count += total.count
        usdMinor += parseMinor(total.staked) ?? 0n
      }
      return { count, usdMinor }
    }
    return { bear: fold('bear'), bull: fold('bull') }
  }, [totals])

  /** Bets split by side, biggest first, with a deterministic tiebreak. */
  const columns = useMemo(() => {
    function column(side: Side) {
      return bets
        .filter((bet) => PICK_SIDE[bet.pick] === side)
        .map((bet) => ({ bet, usd: usdMinorOf(bet.wager, bet.currency) }))
        .sort((a, b) => {
          if (a.usd !== b.usd) return b.usd > a.usd ? 1 : -1
          return a.bet.username.localeCompare(b.bet.username)
        })
        .map((row) => row.bet)
    }
    return { bear: column('bear'), bull: column('bull') }
  }, [bets])

  const hidden =
    Math.max(0, columns.bear.length - COLLAPSED_ROWS) +
    Math.max(0, columns.bull.length - COLLAPSED_ROWS)

  const open = phase === 'betting'
  const closedReason =
    phase === 'running'
      ? 'Round in play — Trenball reopens the moment it busts.'
      : 'Round settled — the next betting window opens in a moment.'

  function adjust(fn: (n: bigint) => bigint): void {
    const next = fn(stakeMinor ?? 0n)
    setStake(fromMinor(next < 0n ? 0n : next, currency))
  }

  /** What a winning ticket returns at the CURRENT stake, priced exactly as the
   *  engine settles it — same BigInt path, not a rounded display multiplier. */
  function potential(pick: TrenballPick): string | null {
    if (stakeMinor === null || stakeMinor <= 0n) return null
    return fromMinor(trenballPayout(stakeMinor, pick), currency)
  }

  function reasonFor(pick: TrenballPick): string {
    const price = `${trenballDisplayMultiplier(pick)}x`
    const win = `Wins when ${PICK_WINS[pick]}. Pays ${price} (exactly ${trenballMultiplier(pick).toFixed(6)}x).`
    if (backed.has(pick)) return `Already backed for ${backed.get(pick)} ${currency} this round. ${win}`
    if (!open) return `${closedReason} ${win}`
    if (!stakeUsable) return `Enter a stake first. ${win}`
    if (overBalance) return `Not enough ${currency}. ${win}`
    const payout = potential(pick)
    return payout === null ? win : `${win} ${stake} ${currency} returns ${payout} ${currency}.`
  }

  async function place(pick: TrenballPick): Promise<void> {
    if (!open || !stakeUsable || overBalance || backed.has(pick) || pending !== null) return
    setPending(pick)
    try {
      await onBet({ stake, pick })
    } finally {
      setPending(null)
    }
  }

  return (
    <section className="panel flex flex-col gap-4 p-4" aria-label="Trenball">
      {/* Mascots ---------------------------------------------------------- */}
      <div className="grid grid-cols-2 gap-3">
        <MascotCard side="bear" summary={summary.bear} />
        <MascotCard side="bull" summary={summary.bull} />
      </div>

      {/* Live bets, one column per side ------------------------------------ */}
      <div className="grid grid-cols-2 gap-3">
        <BetColumn side="bear" rows={columns.bear} expanded={expanded} />
        <BetColumn side="bull" rows={columns.bull} expanded={expanded} />
      </div>

      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="-mt-2 rounded-lg border border-line-soft py-2 text-xs font-semibold text-muted transition-colors hover:bg-elevated/40 hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
        >
          {expanded ? 'Show Less' : `Show More (${hidden})`}
        </button>
      )}

      {/* Stake — same control shape as shared/BetControls -------------------- */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted">
          <span>Bet amount</span>
          <span className="tabular text-faint">
            {balances[currency] ?? '0'} {currency}
          </span>
        </div>
        <div
          className={cn(
            'flex items-center gap-1 rounded-lg border bg-surface pr-1 pl-3 transition-colors focus-within:border-brand/60',
            overBalance ? 'border-danger/60' : 'border-line',
          )}
        >
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={stake}
            onChange={(e) => setStake(e.target.value)}
            aria-label="Trenball bet amount"
            className="tabular no-spin h-10 w-full min-w-0 bg-transparent text-sm outline-none"
          />
          <span className="shrink-0 font-bold" style={{ color: config.color }}>
            {config.symbol}
          </span>
          <button
            type="button"
            onClick={() => adjust((n) => n / 2n)}
            className="h-7 shrink-0 rounded-md bg-elevated px-2 text-xs font-semibold text-muted transition-colors hover:bg-line hover:text-ink"
          >
            ½
          </button>
          <button
            type="button"
            onClick={() => adjust((n) => n * 2n)}
            className="h-7 shrink-0 rounded-md bg-elevated px-2 text-xs font-semibold text-muted transition-colors hover:bg-line hover:text-ink"
          >
            2×
          </button>
        </div>
        {overBalance && <p className="mt-1 text-xs text-danger">Not enough {currency}</p>}
      </div>

      {/* Why the buttons are dead, when they are ---------------------------- */}
      {!open && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg border border-line-soft bg-surface px-3 py-2 text-xs text-muted"
        >
          <Lock className="size-3.5 shrink-0 text-faint" aria-hidden />
          {closedReason}
        </p>
      )}

      {/* Four picks --------------------------------------------------------- */}
      {user ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TRENBALL_PICKS.map((pick) => (
            <div key={pick} className="flex flex-col gap-1">
              <PickButton
                pick={pick}
                backedWager={backed.get(pick) ?? null}
                disabled={!open || busy || pending !== null || !stakeUsable || overBalance}
                loading={pending === pick}
                title={reasonFor(pick)}
                onClick={() => void place(pick)}
              />
              <PayoutCaption pick={pick} />
            </div>
          ))}
        </div>
      ) : (
        /* Logged out: the prices stay on screen, because they are the thing a
           visitor is here to read. Only the action needs an account. */
        <div className="flex flex-col gap-2">
          <Button size="xl" onClick={() => openAuth('login')} className="w-full">
            Sign in to play
          </Button>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TRENBALL_PICKS.map((pick) => (
              <div
                key={pick}
                className="flex flex-col items-center gap-1 rounded-lg border px-2 py-2"
                style={{
                  borderColor: tint(PICK_TONE[pick], 30),
                  backgroundColor: tint(PICK_TONE[pick], 8),
                }}
              >
                <span
                  className="flex items-center gap-1.5 text-xs font-bold"
                  style={{ color: PICK_TONE[pick] }}
                >
                  <Dot tone={PICK_TONE[pick]} />
                  {PICK_LABEL[pick]}
                </span>
                <PayoutCaption pick={pick} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* The overlaps, said out loud ---------------------------------------- */}
      <p className="flex items-start gap-2 rounded-lg border border-line-soft bg-surface px-3 py-2 text-xs leading-relaxed text-muted">
        <Info className="mt-0.5 size-3.5 shrink-0 text-faint" aria-hidden />
        <span>
          These four are <span className="font-semibold text-ink">independent bets</span>, not one
          choice — and they overlap. An instant bust wins{' '}
          <span className="font-semibold" style={{ color: PICK_TONE.crash }}>
            Crash
          </span>{' '}
          <em>and</em>{' '}
          <span className="font-semibold" style={{ color: PICK_TONE.red }}>
            Red
          </span>
          ; a round past {TRENBALL_MOON_AT.toFixed(2)}x wins{' '}
          <span className="font-semibold" style={{ color: PICK_TONE.green }}>
            Green
          </span>{' '}
          <em>and</em>{' '}
          <span className="font-semibold" style={{ color: PICK_TONE.moon }}>
            Moon
          </span>
          . Back several and each pays on its own; every pick is priced to the same 99% return, so
          combining them is neither a discount nor a penalty.
        </span>
      </p>
    </section>
  )
}

/* ------------------------------------------------------------------ pieces  */

function Dot({ tone, className }: { tone: string; className?: string }): ReactElement {
  return (
    <span
      aria-hidden
      className={cn('size-2 shrink-0 rounded-full', className)}
      style={{ backgroundColor: tone }}
    />
  )
}

function PayoutCaption({ pick }: { pick: TrenballPick }): ReactElement {
  return (
    <p className="tabular text-center text-[11px] leading-tight text-muted">
      Bet {PICK_LABEL[pick]} Payout:{' '}
      <span className="font-semibold" style={{ color: PICK_TONE[pick] }}>
        {trenballDisplayMultiplier(pick)}x
      </span>
    </p>
  )
}

function PickButton({
  pick,
  backedWager,
  disabled,
  loading,
  title,
  onClick,
}: {
  pick: TrenballPick
  backedWager: string | null
  disabled: boolean
  loading: boolean
  title: string
  onClick: () => void
}): ReactElement {
  const tone = PICK_TONE[pick]
  const held = backedWager !== null
  // A pick already on the table is never re-armed: one bet per colour per round.
  const dead = disabled || held || loading

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={dead}
      title={title}
      aria-label={`Bet ${PICK_LABEL[pick]} — ${title}`}
      className={cn(
        'flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl border text-sm font-bold transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
        dead ? 'cursor-not-allowed opacity-60' : 'hover:brightness-110',
      )}
      style={{
        color: tone,
        borderColor: tint(tone, held ? 55 : 35),
        backgroundColor: tint(tone, held ? 20 : 12),
      }}
    >
      <span className="flex items-center gap-1.5 leading-none">
        {loading ? (
          <span
            aria-hidden
            className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent"
          />
        ) : held ? (
          <Check className="size-3.5" aria-hidden />
        ) : (
          <Dot tone={tone} />
        )}
        Bet {PICK_LABEL[pick]}
      </span>
      {held && (
        <span className="tabular text-[10px] leading-none font-semibold opacity-80">
          Backed {backedWager}
        </span>
      )}
    </button>
  )
}

function MascotCard({
  side,
  summary,
}: {
  side: Side
  summary: { count: number; usdMinor: bigint }
}): ReactElement {
  const tone = SIDE_TONE[side]
  const Trend = side === 'bear' ? TrendingDown : TrendingUp
  const picks = SIDE_PICKS[side].map((p) => PICK_LABEL[p]).join(' + ')

  return (
    <div
      className="flex flex-col gap-2 rounded-card border p-3"
      style={{ borderColor: tint(tone, 25), backgroundColor: tint(tone, 7) }}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className="flex items-center gap-1.5 text-xs font-bold tracking-wide uppercase"
          style={{ color: tone }}
        >
          <Trend className="size-3.5" aria-hidden />
          {SIDE_LABEL[side]}
        </span>
        <span className="truncate text-[11px] text-muted">{picks}</span>
      </div>

      <div className="flex justify-center" style={{ color: tone }}>
        {side === 'bear' ? <BearArt /> : <BullArt />}
      </div>

      {/* Coloured summary bar: who is on this side, and for how much. */}
      <div
        className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5"
        style={{ backgroundColor: tint(tone, 16) }}
      >
        <span
          className="tabular flex items-center gap-1.5 text-xs font-semibold"
          style={{ color: tone }}
        >
          <Users className="size-3.5" aria-hidden />
          {summary.count}
          <span className="sr-only"> players on the {SIDE_LABEL[side].toLowerCase()} side</span>
        </span>
        <span
          className="tabular text-sm font-bold"
          style={{ color: tone }}
          title={`Combined ${picks} stake this round, converted to USD at reference rates.`}
        >
          <span className="mr-0.5 opacity-70" aria-hidden>
            ≈
          </span>
          {formatUsd(summary.usdMinor)}
        </span>
      </div>
    </div>
  )
}

function BetColumn({
  side,
  rows,
  expanded,
}: {
  side: Side
  rows: { username: string; currency: string; wager: string; pick: TrenballPick }[]
  expanded: boolean
}): ReactElement {
  const visible = expanded ? rows : rows.slice(0, COLLAPSED_ROWS)

  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-card border border-line-soft bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-line-soft px-3 py-1.5 text-[11px] font-medium text-faint">
        <span className="truncate">Player</span>
        <span className="shrink-0">Bet</span>
      </div>

      {/* Its own scroller: a long side never stretches the panel. */}
      <div className={cn('min-h-0 overflow-y-auto', expanded ? 'max-h-64' : 'max-h-44')}>
        {visible.length === 0 ? (
          <p className="px-3 py-6 text-center text-[11px] text-faint">
            No {SIDE_LABEL[side].toLowerCase()} bets yet.
          </p>
        ) : (
          <ul>
            {visible.map((bet) => (
              /* One bet per (player, pick), so the pair is a stable, unique key. */
              <li
                key={`${bet.username}:${bet.pick}`}
                className="flex items-center justify-between gap-2 border-t border-line-soft/60 px-3 py-1.5 first:border-t-0"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="size-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: PICK_TONE[bet.pick] }}
                    aria-hidden
                  />
                  <span className="truncate text-xs text-muted" title={bet.username}>
                    {bet.username}
                  </span>
                  <span className="sr-only">backed {PICK_LABEL[bet.pick]}</span>
                </span>
                <span className="tabular flex shrink-0 items-center gap-1 text-xs text-ink">
                  {bet.wager}
                  <CoinIcon code={bet.currency} className="size-4" />
                  <span className="sr-only">{bet.currency}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ mascots */
/*
 * Both are inline SVG — no network, no image files — drawn entirely in
 * `currentColor` so the parent's side tone paints them and light mode needs no
 * second copy. Silhouettes are a low-opacity fill of the same colour, which
 * keeps them legible on a white card and on a near-black one.
 */

function BearArt(): ReactElement {
  return (
    <svg
      viewBox="0 0 120 112"
      className="h-20 w-auto"
      role="img"
      aria-label="Bear, the downside of the market"
    >
      <g
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Round ears — the fastest way to read "bear" and not "bull". */}
        <circle cx="31" cy="34" r="14" />
        <circle cx="89" cy="34" r="14" />
        <ellipse cx="60" cy="64" rx="34" ry="31" />
        <ellipse cx="60" cy="80" rx="18" ry="13" strokeWidth="3" />
      </g>
      <g fill="currentColor">
        <circle cx="31" cy="34" r="6" fillOpacity="0.4" />
        <circle cx="89" cy="34" r="6" fillOpacity="0.4" />
        <circle cx="47" cy="58" r="4.2" />
        <circle cx="73" cy="58" r="4.2" />
        <ellipse cx="60" cy="74" rx="6.5" ry="4.5" />
      </g>
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="3">
        {/* Muzzle line and a downturned mouth. */}
        <path d="M60 78.5v5" />
        <path d="M60 83.5q-6 5-11.5 1" />
        <path d="M60 83.5q6 5 11.5 1" />
        {/* Brows low at the nose: a scowl, and it points down like the trend. */}
        <path d="M38 46l14 6" strokeWidth="4" />
        <path d="M82 46l-14 6" strokeWidth="4" />
      </g>
    </svg>
  )
}

function BullArt(): ReactElement {
  return (
    <svg
      viewBox="0 0 120 112"
      className="h-20 w-auto"
      role="img"
      aria-label="Bull, the upside of the market"
    >
      <g
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Horns sweep out and up — the whole silhouette points skyward. */}
        <path d="M32 44C15 41 8 27 14 15c11 7 17 9 23 12Z" />
        <path d="M88 44c17-3 24-17 18-29-11 7-17 9-23 12Z" />
        <ellipse cx="24" cy="60" rx="10" ry="6.5" transform="rotate(-20 24 60)" strokeWidth="3" />
        <ellipse cx="96" cy="60" rx="10" ry="6.5" transform="rotate(20 96 60)" strokeWidth="3" />
        <path d="M60 32c18 0 29 12 29 28 0 15-7 25-15 30-5 3-9 5-14 5s-9-2-14-5c-8-5-15-15-15-30 0-16 11-28 29-28Z" />
        <ellipse cx="60" cy="82" rx="17" ry="12" strokeWidth="3" />
      </g>
      <g fill="currentColor">
        <circle cx="48" cy="60" r="4.2" />
        <circle cx="72" cy="60" r="4.2" />
        <ellipse cx="53" cy="81" rx="3.2" ry="4" />
        <ellipse cx="67" cy="81" rx="3.2" ry="4" />
      </g>
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="3">
        {/* Nose ring, hung off the muzzle. */}
        <circle cx="60" cy="96" r="7.5" />
        <path d="M39 50l14 5" strokeWidth="4" />
        <path d="M81 50l-14 5" strokeWidth="4" />
      </g>
    </svg>
  )
}
