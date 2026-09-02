import { HOUSE_EDGE } from '../constants'

export interface LimboInput {
  targetMultiplier: number
}

export interface LimboOutcome {
  result: number
  won: boolean
  multiplier: number
  winChance: number
}

export const LIMBO_MAX_MULTIPLIER = 1_000_000
export const LIMBO_MIN_MULTIPLIER = 1.01
export const LIMBO_FLOATS = 1

/**
 * result = (1 - edge) / (1 - f), which makes P(result >= m) = (1 - edge) / m —
 * so the expected return is exactly 1 - edge at every target the player picks.
 */
export function limboFromFloats(floats: number[], input: LimboInput): LimboOutcome {
  const raw = (1 - HOUSE_EDGE) / (1 - floats[0])
  const result = Math.min(LIMBO_MAX_MULTIPLIER, Math.floor(raw * 100) / 100)
  return {
    result,
    won: result >= input.targetMultiplier,
    multiplier: input.targetMultiplier,
    winChance: (100 * (1 - HOUSE_EDGE)) / input.targetMultiplier,
  }
}

export function validateLimbo(input: LimboInput): string | null {
  if (!Number.isFinite(input.targetMultiplier)) return 'Target must be a number'
  if (input.targetMultiplier < LIMBO_MIN_MULTIPLIER) return `Minimum target is ${LIMBO_MIN_MULTIPLIER}x`
  if (input.targetMultiplier > LIMBO_MAX_MULTIPLIER) return `Maximum target is ${LIMBO_MAX_MULTIPLIER}x`
  return null
}
