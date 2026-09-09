'use client'

import { useMemo, useRef, useState, type ReactElement } from 'react'
import { Check } from 'lucide-react'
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
import { CURRENCIES, fromMinor, toMinor } from '@/lib/currencies'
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

interface Props {
  phase: Phase
  /** Picks this player holds on the round being played. */
  myPicks: { pick: TrenballPick; wager: string }[]
  /**
   * Picks committed while the round was in play, waiting for the next betting
   * window — the classic panel's "Bet (Next Round)", one slot per pick. The
   * parent owns the queue (nothing is staked until the window opens); this panel
   * only shows it and offers the cancel.
   */
  queuedPicks: TrenballBetRequest[]
  onCancelQueue: (pick: TrenballPick) => void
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

/**
 * The small text buttons inside the stake box (½, 2×). Matches the stake row in
 * CrashControls: 32px in a 40px row, and a focus ring, which these lacked.
 */
const INPUT_BUTTON =
  'h-8 shrink-0 rounded-md bg-elevated px-2.5 text-xs font-semibold text-muted transition-colors ' +
  'hover:bg-line hover:text-ink active:brightness-95 ' +
  'focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-brand'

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

/** Which picks a player holds, and for how much. One bet per pick per round. */
function bookOf(entries: { pick: TrenballPick; wager: string }[]): Map<TrenballPick, string> {
  const map = new Map<TrenballPick, string>()
  for (const entry of entries) map.set(entry.pick, entry.wager)
  return map
}

/* ------------------------------------------------------------------ panel   */

export function TrenballPanel({
  phase,
  myPicks,
  queuedPicks,
  onCancelQueue,
  busy,
  onBet,
}: Props): ReactElement {
  const { user, balances, currency, openAuth } = useSession()
  const [stake, setStake] = useState('1')
  const [pending, setPending] = useState<Set<TrenballPick>>(new Set())
  const inFlight = useRef(new Set<TrenballPick>())

  const config = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0]
  const balanceMinor = parseMinor(balances[currency] ?? '0') ?? 0n
  const stakeMinor = parseMinor(stake)
  const overBalance = stakeMinor !== null && stakeMinor > balanceMinor
  const stakeUsable = stakeMinor !== null && stakeMinor > 0n

  /*
   * A ROUND IN PLAY DOES NOT CLOSE THE BOOK. Outside the betting window a pick
   * is committed to the NEXT one instead of being refused — the parent holds it
   * and sends it when the window opens, which is the contract the classic panel
   * already runs on. Nothing is staked in the meantime, so the button is a
   * commitment the player can take back, not a bet.
   */
  const forNext = phase !== 'betting'

  const backed = useMemo(() => bookOf(myPicks), [myPicks])
  const queued = useMemo(
    () => new Map(queuedPicks.map((entry) => [entry.pick, entry.stake] as const)),
    [queuedPicks],
  )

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
    const rides = forNext ? ' Goes in when the next betting window opens.' : ''
    const win = `Wins when ${PICK_WINS[pick]}. Pays ${price} (exactly ${trenballMultiplier(pick).toFixed(6)}x).${rides}`
    if (queued.has(pick)) {
      return `Queued for the next round at ${queued.get(pick)} ${currency} — tap to cancel. ${win}`
    }
    if (backed.has(pick)) return `Already backed for ${backed.get(pick)} ${currency} this round. ${win}`
    if (!stakeUsable) return `Enter a stake first. ${win}`
    if (overBalance) return `Not enough ${currency}. ${win}`
    const payout = potential(pick)
    return payout === null ? win : `${win} ${stake} ${currency} returns ${payout} ${currency}.`
  }

  async function place(pick: TrenballPick): Promise<void> {
    // A queued pick's button is its own cancel, so it never reaches here.
    if (!stakeUsable || overBalance || (!forNext && backed.has(pick)) || inFlight.current.has(pick)) return
    inFlight.current.add(pick)
    setPending(new Set(inFlight.current))
    try {
      await onBet({ stake, pick })
    } finally {
      inFlight.current.delete(pick)
      setPending(new Set(inFlight.current))
    }
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Trenball">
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
            className={INPUT_BUTTON}
          >
            ½
          </button>
          <button
            type="button"
            onClick={() => adjust((n) => n * 2n)}
            className={INPUT_BUTTON}
          >
            2×
          </button>
        </div>
        {overBalance && <p className="mt-1 text-xs text-danger">Not enough {currency}</p>}
      </div>


      <div className="grid grid-cols-4 gap-2">
        {['1', '10', '100', '1000'].map((value) => <button key={value} type="button" onClick={() => setStake(value)} className="h-8 rounded-lg bg-elevated/30 text-xs font-bold text-muted">{value === '1000' ? '1.0k' : value}</button>)}
      </div>
      {/* Four picks --------------------------------------------------------- */}
      {user ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TRENBALL_PICKS.map((pick) => (
            <div key={pick} className="flex flex-col gap-1">
              <PickButton
                pick={pick}
                backedWager={forNext ? null : backed.get(pick) ?? null}
                queuedStake={queued.get(pick) ?? null}
                forNext={forNext}
                disabled={pending.has(pick) || !stakeUsable || overBalance}
                loading={pending.has(pick)}
                title={reasonFor(pick)}
                onClick={() => {
                  // The queued pick's button IS its cancel — same flip the
                  // classic panel makes turning "Bet" into "Cancel queued bet".
                  if (queued.has(pick)) onCancelQueue(pick)
                  else void place(pick)
                }}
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
                className="flex flex-col items-center gap-1 rounded-lg border-b-[3px] bg-elevated px-2 py-2"
                style={{ borderBottomColor: PICK_TONE[pick] }}
              >
                <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  <Dot tone={PICK_TONE[pick]} />
                  {PICK_LABEL[pick]}
                </span>
                <PayoutCaption pick={pick} />
              </div>
            ))}
          </div>
        </div>
      )}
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

/** The price line under a bet button — dot, name, price, as BC.Game prints it. */
function PayoutCaption({ pick }: { pick: TrenballPick }): ReactElement {
  return (
    <p className="tabular flex items-center justify-center gap-1.5 text-[11px] leading-tight text-muted">
      <Dot tone={PICK_TONE[pick]} />
      <span className="truncate">
        Bet {PICK_LABEL[pick]} Payout:{' '}
        <span className="font-semibold" style={{ color: PICK_TONE[pick] }}>
          {trenballDisplayMultiplier(pick)}x
        </span>
      </span>
    </p>
  )
}

function PickButton({
  pick,
  backedWager,
  queuedStake,
  forNext,
  disabled,
  loading,
  title,
  onClick,
}: {
  pick: TrenballPick
  backedWager: string | null
  /** Committed to the next round, not yet staked. The button becomes its cancel. */
  queuedStake: string | null
  /** Outside the betting window, so a fresh tap queues rather than bets. */
  forNext: boolean
  disabled: boolean
  loading: boolean
  title: string
  onClick: () => void
}): ReactElement {
  const tone = PICK_TONE[pick]
  const held = backedWager !== null
  const waiting = queuedStake !== null
  /*
   * A pick already on the table is never re-armed: one bet per colour per round.
   * A QUEUED pick stays live, because its button is the cancel — the same flip
   * the classic panel makes when it turns "Bet" into "Cancel queued bet".
   */
  const dead = (disabled && !waiting) || held || loading

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={dead}
      title={title}
      aria-label={
        waiting ? `Cancel the queued ${PICK_LABEL[pick]} bet` : `Bet ${PICK_LABEL[pick]} — ${title}`
      }
      className={cn(
        'flex h-12 flex-col items-center justify-center gap-0.5 rounded-lg border-b-[3px] text-sm font-bold transition-colors',
        waiting ? 'text-black' : 'bg-elevated text-ink',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
        dead ? 'cursor-not-allowed opacity-60' : 'hover:bg-line',
      )}
      style={{
        borderBottomColor: tone,
        backgroundColor: waiting ? tone : held ? tint(tone, 18) : undefined,
      }}
    >
      <span className="flex items-center gap-1.5 leading-none">
        {loading ? (
          <span
            aria-hidden
            className="size-3 animate-spin rounded-full border-2 border-t-transparent"
            style={{ borderColor: tone, borderTopColor: 'transparent' }}
          />
        ) : waiting ? (
          <span className="size-3.5 animate-spin rounded-full border-2 border-black/25 border-t-black" aria-hidden />
        ) : held ? (
          <Check className="size-3.5" style={{ color: tone }} aria-hidden />
        ) : (
          <Dot tone={tone} />
        )}
        {waiting ? 'Click to cancel' : `Bet ${PICK_LABEL[pick]}`}
      </span>
      {!waiting && (held ? (
        <span className="tabular text-[10px] leading-none font-semibold text-muted">
          Backed {backedWager}
        </span>
      ) : (
        forNext && (
          <span className="text-[10px] leading-none font-semibold text-faint">Next round</span>
        )
      ))}
    </button>
  )
}
