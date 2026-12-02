import 'server-only'
import { randomInt } from 'crypto'
import { DEFAULT_CURRENCY, UNIT, fromMinor } from './currencies'

export const SPIN_CURRENCY = DEFAULT_CURRENCY

export interface SpinPrize {
  index: number
  /** Display label on the wheel. */
  label: string
  /** Whole USDT units credited on win. */
  units: number
  /** Relative weight for weighted random pick. */
  weight: number
  color: string
}

/** Eight-slice lucky wheel — smaller prizes are much more common. */
export const SPIN_PRIZES: readonly SpinPrize[] = [
  { index: 0, label: '1', units: 1, weight: 28, color: '#ef4444' },
  { index: 1, label: '2', units: 2, weight: 22, color: '#22c55e' },
  { index: 2, label: '5', units: 5, weight: 18, color: '#38bdf8' },
  { index: 3, label: '10', units: 10, weight: 12, color: '#f97316' },
  { index: 4, label: '15', units: 15, weight: 9, color: '#fbbf24' },
  { index: 5, label: '25', units: 25, weight: 6, color: '#a78bfa' },
  { index: 6, label: '50', units: 50, weight: 3, color: '#ec4899' },
  { index: 7, label: '100', units: 100, weight: 2, color: '#1e3a5f' },
]

export function spinPrizeMinor(units: number): bigint {
  return BigInt(units) * UNIT
}

export function formatSpinPrize(units: number): string {
  return fromMinor(spinPrizeMinor(units), SPIN_CURRENCY)
}

/** UTC calendar day key used for the once-per-day lock. */
export function utcDayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10)
}

/** Instant the next UTC day starts (when the free spin refreshes). */
export function nextUtcMidnight(from = new Date()): Date {
  const next = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + 1))
  return next
}

export function pickSpinPrize(): SpinPrize {
  const total = SPIN_PRIZES.reduce((sum, p) => sum + p.weight, 0)
  let roll = randomInt(total)
  for (const prize of SPIN_PRIZES) {
    roll -= prize.weight
    if (roll < 0) return prize
  }
  return SPIN_PRIZES[SPIN_PRIZES.length - 1]!
}

export function publicPrizeList() {
  return SPIN_PRIZES.map((p) => ({
    index: p.index,
    label: p.label,
    amount: formatSpinPrize(p.units),
    currency: SPIN_CURRENCY,
    color: p.color,
  }))
}
