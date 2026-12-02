/**
 * Up & Down expiry rooms — BC.Game-style 5s / 10s / 40s tables.
 * Each (asset × duration) is its own live round stream.
 */

export const PREDICTION_DURATION_SECS = [5, 10, 40] as const
export type PredictionDurationSec = (typeof PREDICTION_DURATION_SECS)[number]

export interface PredictionDurationConfig {
  sec: PredictionDurationSec
  /** Window to place bets before the round locks. */
  bettingMs: number
  /** Live run after lock until settle. */
  lockedMs: number
  /** Pause between settle and the next round. */
  settleMs: number
  /** Live sample interval for this room. */
  tickMs: number
}

export const PREDICTION_DURATIONS: PredictionDurationConfig[] = [
  { sec: 5, bettingMs: 5_000, lockedMs: 5_000, settleMs: 2_000, tickMs: 100 },
  { sec: 10, bettingMs: 8_000, lockedMs: 10_000, settleMs: 3_000, tickMs: 100 },
  { sec: 40, bettingMs: 20_000, lockedMs: 40_000, settleMs: 5_000, tickMs: 100 },
]

export function getDurationConfig(sec: number): PredictionDurationConfig {
  const hit = PREDICTION_DURATIONS.find((d) => d.sec === sec)
  if (!hit) throw new Error(`Unsupported prediction duration: ${sec}s`)
  return hit
}

export function isPredictionDuration(sec: number): sec is PredictionDurationSec {
  return PREDICTION_DURATIONS.some((d) => d.sec === sec)
}

/** DB + in-memory room id, e.g. `BTC:5`. */
export function roomKey(symbol: string, durationSec: number): string {
  return `${symbol}:${durationSec}`
}

export function parseRoomKey(key: string): { symbol: string; durationSec: PredictionDurationSec } | null {
  const match = /^([A-Z0-9]+):(\d+)$/.exec(key)
  if (!match) return null
  const symbol = match[1]!
  const durationSec = Number(match[2])
  if (!isPredictionDuration(durationSec)) return null
  return { symbol, durationSec }
}

export function stepsFor(config: PredictionDurationConfig): number {
  return (config.bettingMs + config.lockedMs) / config.tickMs
}
