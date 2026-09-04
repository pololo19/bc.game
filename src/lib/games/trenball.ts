import { HOUSE_EDGE } from '../constants'

/**
 * Trenball — the four side bets on a crash round. Nothing here is random: a
 * Trenball bet is settled from the SAME crash point as the classic game, so this
 * file is pure arithmetic over the crash curve and is safe in the browser.
 *
 * The crash curve is P(crash >= m) = (1 - HOUSE_EDGE) / m, so every number below
 * is derived from HOUSE_EDGE and the thresholds — never hardcoded.
 *
 * The four picks deliberately OVERLAP; they are independent bets, not a
 * partition, and a player may hold any combination of them on one round:
 *
 *   crash  busts at 1.00x       0.019802   49.9950x  (shown 49.99x)
 *   red    crash point < 2.00x  0.505       1.9604x  (shown  1.96x)
 *   green  crash point >= 2.00x 0.495       2.0000x
 *   moon   crash point >= 10.0x 0.099      10.0000x
 *
 * A 1.00x round pays BOTH crash and red. A 12x round pays BOTH green and moon.
 * Each pick is priced to 99% on its own, so backing several is neither a hedge
 * bonus nor a penalty.
 */

export type TrenballPick = 'crash' | 'red' | 'green' | 'moon'

export const TRENBALL_PICKS: TrenballPick[] = ['crash', 'red', 'green', 'moon']

/**
 * The two halves of the market. Bear is the pair that pays when the round dies
 * early (crash + red), bull the pair that pays when it runs (green + moon), and
 * every surface that groups picks — the board and the round's bet list — reads
 * the split from here rather than restating it.
 */
export type TrenballSide = 'bear' | 'bull'

export const TRENBALL_SIDES: TrenballSide[] = ['bear', 'bull']

export const TRENBALL_PICK_SIDE: Record<TrenballPick, TrenballSide> = {
  crash: 'bear',
  red: 'bear',
  green: 'bull',
  moon: 'bull',
}

export const TRENBALL_SIDE_PICKS: Record<TrenballSide, TrenballPick[]> = {
  bear: TRENBALL_PICKS.filter((p) => TRENBALL_PICK_SIDE[p] === 'bear'),
  bull: TRENBALL_PICKS.filter((p) => TRENBALL_PICK_SIDE[p] === 'bull'),
}

/**
 * Crash points are quantised to 2dp by `crashPointFromHashHex`
 * (`Math.floor(raw * 100) / 100`), so 1.01 is the very next value above a bust.
 */
export const CRASH_POINT_STEP = 0.01

/**
 * "Crash" wins on an instant bust, i.e. a crash point of exactly 1.00x, which is
 * the same thing as *below* the first step above it. Expressing it as a
 * threshold keeps it on the same footing as red: both are "under" bets, so both
 * price off the curve rather than off a special case.
 *
 * P(bust) = 1 - P(crash >= 1.01) = 1 - 0.99/1.01 = 2/101 ≈ 1.98%, priced at
 * 0.99 / (2/101) = 49.995x.
 */
export const TRENBALL_CRASH_UNDER = 1 + CRASH_POINT_STEP

/** Green pays from 2.00x, moon from 10.00x; red is the complement of green. */
export const TRENBALL_GREEN_AT = 2
export const TRENBALL_MOON_AT = 10

/**
 * The multiplier each pick is measured against. Red shares green's threshold
 * because it wins exactly when green does not, and crash sits just above 1.00x.
 */
const THRESHOLD: Record<TrenballPick, number> = {
  crash: TRENBALL_CRASH_UNDER,
  red: TRENBALL_GREEN_AT,
  green: TRENBALL_GREEN_AT,
  moon: TRENBALL_MOON_AT,
}

/**
 * Which side of its threshold a pick wins on. `true` = wins BELOW it (crash,
 * red), `false` = wins AT OR ABOVE it (green, moon). This one flag drives both
 * the probability and the settlement test, so the two can never disagree.
 */
const WINS_BELOW: Record<TrenballPick, boolean> = {
  crash: true,
  red: true,
  green: false,
  moon: false,
}

/** Target return on every pick — the 1% edge lives in the price, as everywhere else. */
const RETURN = 1 - HOUSE_EDGE

/**
 * Payouts are scaled through an integer, and 2dp is not enough: red pays
 * 0.99 / 0.505 = 1.960396…, and truncating that to 1.96 would quietly widen the
 * edge to 1.02%. Six decimal places holds the return to within 2e-8.
 */
export const TRENBALL_PAYOUT_PRECISION = 1_000_000
const PAYOUT_PRECISION = BigInt(TRENBALL_PAYOUT_PRECISION)

/** P(crash >= m) on this game's curve. */
function probAtOrAbove(multiplier: number): number {
  return RETURN / multiplier
}

export function isTrenballPick(value: unknown): value is TrenballPick {
  return typeof value === 'string' && (TRENBALL_PICKS as string[]).includes(value)
}

/** True chance of the pick landing. crash = 0.0198, red = 0.505, green = 0.495, moon = 0.099. */
export function trenballProbability(pick: TrenballPick): number {
  const atOrAbove = probAtOrAbove(THRESHOLD[pick])
  return WINS_BELOW[pick] ? 1 - atOrAbove : atOrAbove
}

/**
 * Full-precision payout multiplier: 0.99 / P(pick). Displays round to 49.99x /
 * 1.96x / 2.00x / 10.00x, but settlement must use this value, not the display one.
 */
export function trenballMultiplier(pick: TrenballPick): number {
  return RETURN / trenballProbability(pick)
}

/**
 * What the button shows: 2dp, floored so the sticker can never promise more than
 * settlement pays. 49.995 → "49.99", 1.960396… → "1.96", green "2.00", moon "10.00".
 * Every surface should use this rather than its own toFixed, so one round of
 * rounding can't disagree with another.
 */
export function trenballDisplayMultiplier(pick: TrenballPick): string {
  return (Math.floor(trenballMultiplier(pick) * 100) / 100).toFixed(2)
}

/**
 * Does the pick win on this crash point? The picks overlap on purpose: a 1.00x
 * bust wins crash AND red, a 12x round wins green AND moon.
 */
export function trenballWins(pick: TrenballPick, crashPoint: number): boolean {
  return WINS_BELOW[pick] ? crashPoint < THRESHOLD[pick] : crashPoint >= THRESHOLD[pick]
}

/** Expected return of a pick — 0.99 for all four, checked below. */
export function trenballRtp(pick: TrenballPick): number {
  return trenballProbability(pick) * trenballMultiplier(pick)
}

/**
 * Winning payout in minor units. Integer-scaled the way every other payout in
 * the codebase is, just with more precision than the usual 2dp pattern.
 */
export function trenballPayout(wager: bigint, pick: TrenballPick): bigint {
  return (wager * BigInt(Math.round(trenballMultiplier(pick) * TRENBALL_PAYOUT_PRECISION))) / PAYOUT_PRECISION
}

if (process.env.NODE_ENV !== 'production') {
  for (const pick of TRENBALL_PICKS) {
    // Each pick is its own bet, so each must return 99% on its own — an average
    // across the four would hide a mispriced side.
    const rtp = trenballRtp(pick)
    if (Math.abs(rtp - RETURN) > 1e-9) {
      throw new Error(`Trenball ${pick} has RTP ${rtp.toFixed(9)}, expected ${RETURN}`)
    }
    // And the same check against the integer actually used to pay, which is
    // where a too-coarse scale (1.96 instead of 1.960396…) would show up.
    const paid = Number(BigInt(Math.round(trenballMultiplier(pick) * TRENBALL_PAYOUT_PRECISION))) / TRENBALL_PAYOUT_PRECISION
    const paidRtp = trenballProbability(pick) * paid
    if (Math.abs(paidRtp - RETURN) > 1e-6) {
      throw new Error(`Trenball ${pick} pays ${paid} for a ${paidRtp.toFixed(9)} return, expected ${RETURN}`)
    }
    // The sticker must never promise more than settlement pays.
    if (Number(trenballDisplayMultiplier(pick)) > trenballMultiplier(pick)) {
      throw new Error(`Trenball ${pick} displays ${trenballDisplayMultiplier(pick)}, above its true multiplier`)
    }
  }

  // The crash side is the one derived from the 2dp quantisation of the curve
  // rather than from a round threshold, so pin its probability to the closed
  // form 2/101 — if the crash point ever stops being floored to 2dp, this fires.
  if (Math.abs(trenballProbability('crash') - 2 / 101) > 1e-12) {
    throw new Error(`Trenball crash probability ${trenballProbability('crash')}, expected ${2 / 101}`)
  }

  // The overlaps are load-bearing for the UI copy, so assert them too.
  if (!trenballWins('crash', 1) || !trenballWins('red', 1)) {
    throw new Error('Trenball: a 1.00x bust must win both crash and red')
  }
  if (!trenballWins('green', 12) || !trenballWins('moon', 12)) {
    throw new Error('Trenball: a 12x round must win both green and moon')
  }
  if (trenballWins('crash', 1.01) || trenballWins('green', 1.99) || trenballWins('moon', 9.99)) {
    throw new Error('Trenball: a pick won below its threshold')
  }
}
