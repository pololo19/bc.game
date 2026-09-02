import { HOUSE_EDGE } from '../constants'

export type WheelRisk = 'low' | 'medium' | 'high'
export type WheelSegments = 10 | 20 | 30 | 40 | 50

export interface WheelInput {
  segments: WheelSegments
  risk: WheelRisk
}

export interface WheelOutcome {
  index: number
  multiplier: number
  won: boolean
}

type Spec = { value: number; count: number }[]

/**
 * Wheels are described as runs of {multiplier, count} and expanded into a ring.
 * Every spec sums to `segments * 0.99`, so the flat 1/segments draw yields exactly
 * a 99% return without needing any per-table fudging.
 */
const SPECS: Record<WheelSegments, Record<WheelRisk, Spec>> = {
  10: {
    low: [{ value: 1.2, count: 7 }, { value: 1.5, count: 1 }, { value: 0, count: 2 }],
    medium: [{ value: 1.9, count: 1 }, { value: 1.5, count: 2 }, { value: 2, count: 1 }, { value: 3, count: 1 }, { value: 0, count: 5 }],
    high: [{ value: 9.9, count: 1 }, { value: 0, count: 9 }],
  },
  20: {
    low: [{ value: 1.2, count: 14 }, { value: 1.5, count: 2 }, { value: 0, count: 4 }],
    medium: [{ value: 1.5, count: 8 }, { value: 2, count: 2 }, { value: 3.8, count: 1 }, { value: 0, count: 9 }],
    high: [{ value: 19.8, count: 1 }, { value: 0, count: 19 }],
  },
  30: {
    low: [{ value: 1.2, count: 22 }, { value: 1.65, count: 2 }, { value: 0, count: 6 }],
    medium: [{ value: 1.5, count: 10 }, { value: 2, count: 4 }, { value: 6.7, count: 1 }, { value: 0, count: 15 }],
    high: [{ value: 29.7, count: 1 }, { value: 0, count: 29 }],
  },
  40: {
    low: [{ value: 1.2, count: 30 }, { value: 1.8, count: 2 }, { value: 0, count: 8 }],
    medium: [{ value: 1.5, count: 14 }, { value: 2, count: 6 }, { value: 6.6, count: 1 }, { value: 0, count: 19 }],
    high: [{ value: 39.6, count: 1 }, { value: 0, count: 39 }],
  },
  50: {
    low: [{ value: 1.2, count: 38 }, { value: 1.95, count: 2 }, { value: 0, count: 10 }],
    medium: [{ value: 1.5, count: 18 }, { value: 2, count: 8 }, { value: 6.5, count: 1 }, { value: 0, count: 23 }],
    high: [{ value: 49.5, count: 1 }, { value: 0, count: 49 }],
  },
}

/**
 * Expand a spec into the ring, interleaving the paying segments among the losing
 * ones so the wheel looks like a wheel rather than one solid winning arc.
 */
export function wheelRing(segments: WheelSegments, risk: WheelRisk): number[] {
  const spec = SPECS[segments][risk]
  const paying: number[] = []
  let zeros = 0
  for (const run of spec) {
    if (run.value === 0) zeros += run.count
    else for (let i = 0; i < run.count; i++) paying.push(run.value)
  }
  if (zeros === 0) return paying

  const ring: number[] = []
  const gap = (paying.length + zeros) / zeros
  let placed = 0
  for (let i = 0; i < segments; i++) {
    const wantZero = Math.floor(i / gap) < zeros && Math.abs(i - Math.round(placed * gap)) < 0.5
    if (wantZero && placed < zeros) {
      ring.push(0)
      placed++
    } else if (paying.length) {
      ring.push(paying.shift()!)
    } else {
      ring.push(0)
      placed++
    }
  }
  // Anything left over (rounding slack) goes on the end.
  while (ring.length < segments) ring.push(paying.shift() ?? 0)
  return ring.slice(0, segments)
}

export function wheelFromFloats(floats: number[], input: WheelInput): WheelOutcome {
  const ring = wheelRing(input.segments, input.risk)
  const index = Math.min(Math.floor(floats[0] * input.segments), input.segments - 1)
  const multiplier = ring[index]
  return { index, multiplier, won: multiplier >= 1 }
}

export function wheelRtp(segments: WheelSegments, risk: WheelRisk): number {
  const ring = wheelRing(segments, risk)
  return ring.reduce((a, b) => a + b, 0) / segments
}

export function validateWheel(input: WheelInput): string | null {
  if (![10, 20, 30, 40, 50].includes(input.segments)) return 'Invalid segment count'
  if (!['low', 'medium', 'high'].includes(input.risk)) return 'Invalid risk level'
  return null
}

if (process.env.NODE_ENV !== 'production') {
  for (const segments of [10, 20, 30, 40, 50] as WheelSegments[]) {
    for (const risk of ['low', 'medium', 'high'] as WheelRisk[]) {
      const rtp = wheelRtp(segments, risk)
      if (Math.abs(rtp - (1 - HOUSE_EDGE)) > 1e-6) {
        throw new Error(`Wheel ${segments}/${risk} has RTP ${rtp.toFixed(6)}, expected 0.99`)
      }
    }
  }
}
