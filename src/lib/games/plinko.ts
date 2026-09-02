
export type PlinkoRisk = 'low' | 'medium' | 'high'
export type PlinkoRows = 8 | 12 | 16

export interface PlinkoInput {
  rows: PlinkoRows
  risk: PlinkoRisk
}

export interface PlinkoOutcome {
  path: number[] // 0 = left, 1 = right, one entry per row
  bucket: number // 0 … rows
  multiplier: number
  won: boolean
}

/**
 * Payout tables. Each is symmetric and tuned so the binomial-weighted expected
 * return is 99% — `plinkoRtp()` below recomputes it, and the dev assertion at the
 * bottom of this file fails loudly if a table is ever edited out of balance.
 */
export const PLINKO_TABLES: Record<PlinkoRows, Record<PlinkoRisk, number[]>> = {
  8: {
    low: [5.6, 2.1, 1.1, 1, 0.5, 1, 1.1, 2.1, 5.6],
    medium: [13, 3, 1.3, 0.7, 0.4, 0.7, 1.3, 3, 13],
    high: [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29],
  },
  12: {
    low: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
    medium: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
    high: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
  },
  16: {
    low: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5, 1, 1.1, 1.2, 1.4, 1.4, 2, 9, 16],
    medium: [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3, 0.5, 1, 1.5, 3, 5, 10, 41, 110],
    high: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000],
  },
}

export function plinkoFromFloats(floats: number[], input: PlinkoInput): PlinkoOutcome {
  const path = floats.slice(0, input.rows).map((f) => (f < 0.5 ? 0 : 1))
  const bucket = path.reduce<number>((sum, step) => sum + step, 0)
  const multiplier = PLINKO_TABLES[input.rows][input.risk][bucket]
  return { path, bucket, multiplier, won: multiplier >= 1 }
}

function binomial(n: number, k: number): number {
  let result = 1
  for (let i = 0; i < k; i++) result = (result * (n - i)) / (i + 1)
  return result
}

/** Expected return of a table, for the fairness page and the dev assertion. */
export function plinkoRtp(rows: PlinkoRows, risk: PlinkoRisk): number {
  const table = PLINKO_TABLES[rows][risk]
  const total = 2 ** rows
  return table.reduce((sum, mult, k) => sum + (binomial(rows, k) * mult) / total, 0)
}

export function validatePlinko(input: PlinkoInput): string | null {
  if (![8, 12, 16].includes(input.rows)) return 'Rows must be 8, 12 or 16'
  if (!['low', 'medium', 'high'].includes(input.risk)) return 'Invalid risk level'
  return null
}

if (process.env.NODE_ENV !== 'production') {
  for (const rows of [8, 12, 16] as PlinkoRows[]) {
    for (const risk of ['low', 'medium', 'high'] as PlinkoRisk[]) {
      const rtp = plinkoRtp(rows, risk)
      if (Math.abs(rtp - 0.99) > 0.015) {
        throw new Error(`Plinko table ${rows}/${risk} has RTP ${rtp.toFixed(4)}, expected ~0.99`)
      }
    }
  }
}
