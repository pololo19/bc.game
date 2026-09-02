import { HOUSE_EDGE } from '../constants'
import { shuffleFromFloats } from './shuffle'

export const MINES_TILES = 25
export const MINES_MIN = 1
export const MINES_MAX = 24

/**
 * Mine placement is drawn once, up front — the board is fixed the moment the
 * round starts, so revealing tiles cannot change it.
 */
export function minesFromFloats(floats: number[], mineCount: number): number[] {
  return shuffleFromFloats(floats, MINES_TILES, mineCount).sort((a, b) => a - b)
}

/**
 * Payout after `revealed` safe picks.
 * P(surviving k picks) = Π (safeRemaining - i) / (tiles - i); the payout is the
 * 99%-of-fair inverse of that.
 */
export function minesMultiplier(mineCount: number, revealed: number): number {
  if (revealed <= 0) return 1
  const safe = MINES_TILES - mineCount
  if (revealed > safe) return 0
  let probability = 1
  for (let i = 0; i < revealed; i++) probability *= (safe - i) / (MINES_TILES - i)
  // Round rather than floor: truncating a *payout* multiplier to 2dp would bias
  // every cashout toward the house on top of the stated edge.
  return Math.round(((1 - HOUSE_EDGE) / probability) * 100) / 100
}

/** Full payout ladder, used to render the "next tile pays X" hint. */
export function minesPayoutTable(mineCount: number): number[] {
  const safe = MINES_TILES - mineCount
  return Array.from({ length: safe }, (_, i) => minesMultiplier(mineCount, i + 1))
}

export function validateMines(mineCount: number): string | null {
  if (!Number.isInteger(mineCount)) return 'Mine count must be a whole number'
  if (mineCount < MINES_MIN || mineCount > MINES_MAX) {
    return `Mine count must be between ${MINES_MIN} and ${MINES_MAX}`
  }
  return null
}
