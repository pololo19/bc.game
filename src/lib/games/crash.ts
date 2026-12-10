import { HOUSE_EDGE } from '../constants'

/**
 * Crash — the pure half. Hash-chain generation lives in `lib/crash-chain.ts`
 * because it needs Node's crypto; everything here is safe in the browser.
 */

export const CRASH_CHAIN_LENGTH = 2000
/** Long enough for a busy lobby (50+ stakes) to land before the rocket leaves. */
export const CRASH_BETTING_MS = 10_000
export const CRASH_SETTLE_MS = 2000

/**
 * Crash point from the first 52 bits of a round hash. Uses the same curve as
 * Limbo so the two games share one house edge: P(crash >= m) = (1 - edge) / m,
 * a flat 99% return whatever multiplier a player targets.
 */
export function crashPointFromHashHex(hashHex: string): number {
  const h = parseInt(hashHex.slice(0, 13), 16)
  const f = h / 2 ** 52
  const raw = (1 - HOUSE_EDGE) / (1 - f)
  return Math.max(1, Math.floor(raw * 100) / 100)
}

/** Growth rate of the curve, per millisecond. (~11.5s to 2x) */
const CRASH_RATE = 0.00006

/**
 * The continuous curve, unrounded. This is the same function `multiplierAt`
 * quantises — it exists for DRAWING only, where the 2dp steps read as a
 * staircase at low multipliers. Nothing that settles a bet may use it.
 */
export function rawMultiplierAt(elapsedMs: number): number {
  return Math.max(1, Math.pow(Math.E, CRASH_RATE * elapsedMs))
}

/**
 * Multiplier shown at `elapsedMs` into a round, floored to 2dp — the value the
 * engine ticks on and settles against.
 */
export function multiplierAt(elapsedMs: number): number {
  return Math.max(1, Math.floor(rawMultiplierAt(elapsedMs) * 100) / 100)
}

/** Inverse of `multiplierAt` — when a given multiplier is reached. */
export function timeToMultiplier(multiplier: number): number {
  return Math.log(multiplier) / CRASH_RATE
}
