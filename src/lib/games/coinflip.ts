import { HOUSE_EDGE } from '@/lib/constants'

export type CoinSide = 'heads' | 'tails'

export const COINFLIP_MAX_STREAK = 20

/**
 * Multiplier for a winning streak of `streak` consecutive flips at 99% RTP
 * (1% house edge, matching BC.Game Coinflip: 1.98×, 3.96×, 7.92×, ...).
 */
export function coinflipMultiplier(streak: number): number {
  if (streak <= 0) return 1
  return Number(((1 - HOUSE_EDGE) * Math.pow(2, streak)).toFixed(4))
}

export function coinflipSeries(count = 8): { streak: number; multiplier: number }[] {
  return Array.from({ length: count }, (_, i) => ({
    streak: i + 1,
    multiplier: coinflipMultiplier(i + 1),
  }))
}

/** Fair 50/50 outcome from a uniform float in [0, 1). */
export function coinflipFromFloat(f: number): CoinSide {
  return f < 0.5 ? 'heads' : 'tails'
}
