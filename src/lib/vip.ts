import { UNIT } from './currencies'

/**
 * VIP tiers keyed on lifetime wager in USD. Rakeback is paid as a share of the
 * house edge on every settled bet, which is why the percentages are small — at a
 * 1% edge, 20% rakeback returns 0.2% of turnover.
 */
export interface VipTier {
  level: number
  name: string
  requiredUsd: number
  rakeback: number // fraction of house edge returned
  color: string
}

export const VIP_TIERS: VipTier[] = [
  { level: 0, name: 'Bronze', requiredUsd: 0, rakeback: 0, color: '#a1663a' },
  { level: 1, name: 'Silver', requiredUsd: 1_000, rakeback: 0.05, color: '#c0c6cf' },
  { level: 2, name: 'Gold', requiredUsd: 10_000, rakeback: 0.1, color: '#f6c945' },
  { level: 3, name: 'Platinum', requiredUsd: 50_000, rakeback: 0.15, color: '#7fd7e8' },
  { level: 4, name: 'Diamond', requiredUsd: 250_000, rakeback: 0.2, color: '#5b8cff' },
  { level: 5, name: 'Obsidian', requiredUsd: 1_000_000, rakeback: 0.25, color: '#a479ff' },
]

export function tierFor(wageredUsdMinor: bigint): VipTier {
  const usd = Number(wageredUsdMinor / UNIT)
  let current = VIP_TIERS[0]
  for (const tier of VIP_TIERS) if (usd >= tier.requiredUsd) current = tier
  return current
}

export function nextTier(wageredUsdMinor: bigint): VipTier | null {
  const current = tierFor(wageredUsdMinor)
  return VIP_TIERS[current.level + 1] ?? null
}

/** 0–1 progress toward the next tier. */
export function tierProgress(wageredUsdMinor: bigint): number {
  const current = tierFor(wageredUsdMinor)
  const next = nextTier(wageredUsdMinor)
  if (!next) return 1
  const usd = Number(wageredUsdMinor / UNIT)
  const span = next.requiredUsd - current.requiredUsd
  return Math.min(1, Math.max(0, (usd - current.requiredUsd) / span))
}
