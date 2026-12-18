/** Christmas Carnival — extra rewards, free spins, and bonus through early January. */

export const XMAS_START_MS = Date.UTC(2026, 11, 18) // 18 Dec 2026
export const XMAS_END_MS = Date.UTC(2027, 0, 6) // until 6 Jan 2027 00:00 UTC

export const XMAS_CODE = 'XMAS2026'
/** One-time gift credited on redeem, whole USDT units. */
export const XMAS_GIFT_USDT = 88
/** Extra deposit bonus on top of the usual 180%. */
export const XMAS_EXTRA_DEPOSIT_PCT = 50
export const BASE_DEPOSIT_PCT = 180
/** Extra free lucky spins per UTC day (on top of the usual 1). */
export const XMAS_EXTRA_SPINS = 2

export function isXmas(now = new Date()): boolean {
  const t = now.getTime()
  return t >= XMAS_START_MS && t < XMAS_END_MS
}

export function depositBonusPct(now = new Date()): number {
  return BASE_DEPOSIT_PCT + (isXmas(now) ? XMAS_EXTRA_DEPOSIT_PCT : 0)
}

export function dailySpinLimit(now = new Date()): number {
  return 1 + (isXmas(now) ? XMAS_EXTRA_SPINS : 0)
}

export function xmasEndsAt(): string {
  return new Date(XMAS_END_MS).toISOString()
}
