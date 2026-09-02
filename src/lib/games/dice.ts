import { HOUSE_EDGE } from '../constants'

export type DiceDirection = 'over' | 'under'

export interface DiceInput {
  target: number // 0.01 – 99.99, two decimals
  direction: DiceDirection
}

export interface DiceOutcome {
  roll: number
  won: boolean
  multiplier: number
  winChance: number
}

export const DICE_MIN_TARGET = 0.01
export const DICE_MAX_TARGET = 99.99
export const DICE_FLOATS = 1

export function diceWinChance({ target, direction }: DiceInput): number {
  return direction === 'under' ? target : 100 - target
}

export function diceMultiplier(input: DiceInput): number {
  const chance = diceWinChance(input)
  // 99 / chance — the fair payout of 100/chance, shaved by the 1% edge.
  return Math.round(((100 * (1 - HOUSE_EDGE)) / chance) * 100) / 100
}

/** Pure: one uniform float in [0,1) → outcome. Shared by the server and the verifier. */
export function diceFromFloats(floats: number[], input: DiceInput): DiceOutcome {
  // 10001 buckets gives a uniform roll across 0.00 … 100.00 inclusive.
  const roll = Math.floor(floats[0] * 10001) / 100
  const won = input.direction === 'under' ? roll < input.target : roll > input.target
  return { roll, won, multiplier: diceMultiplier(input), winChance: diceWinChance(input) }
}

export function validateDice(input: DiceInput): string | null {
  if (!Number.isFinite(input.target)) return 'Target must be a number'
  if (input.direction !== 'over' && input.direction !== 'under') return 'Invalid direction'
  if (input.target < DICE_MIN_TARGET || input.target > DICE_MAX_TARGET) {
    return `Target must be between ${DICE_MIN_TARGET} and ${DICE_MAX_TARGET}`
  }
  const chance = diceWinChance(input)
  if (chance < 0.01 || chance > 98) return 'Win chance must be between 0.01% and 98%'
  return null
}
