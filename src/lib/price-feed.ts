import 'server-only'
import { floats } from './provably-fair'

/**
 * A SIMULATED crypto price feed.
 *
 * This app has no network access, no exchange connection and no price API, so
 * every tick below is manufactured on this machine. That is not a stand-in for
 * a "real" feed we would rather have had — it is the thing that makes the
 * prediction game *provably fair*. A real exchange print is unauditable by a
 * player: they cannot prove the house did not cherry-pick the moment it read
 * the tape. A path derived from a pre-committed seed can be recomputed, tick
 * for tick, once that seed is revealed.
 *
 * So: the round publishes sha256(serverSeed) before betting opens, the whole
 * path is derived from (serverSeed, clientSeed, nonce), and the seed is handed
 * back at settlement. The symbols are labels on a random walk. They track
 * nothing real, and the code says so out loud rather than pretending otherwise.
 *
 * Verification in the browser: `floats()` here is mirrored byte-for-byte by
 * `floatsBrowser()` in `lib/rng-browser.ts`; feed its output to the same
 * transform as `pathFromFloats` below and you get the identical array. This
 * module is server-only because it pulls in Node's crypto through the RNG.
 */

export interface PredictionAsset {
  /** Ticker label. Cosmetic — see the file header, nothing here is a quote. */
  symbol: string
  name: string
  /** Where the simulation starts on a cold database; later rounds carry on from the previous close. */
  basePrice: number
  /** Per-step log volatility. Bigger sigma = twitchier chart, identical 50/50 odds. */
  sigma: number
  color: string
}

/** Volatility used when a caller does not name one. */
export const DEFAULT_SIGMA = 0.0006

/** Colours match the currency swatches in `lib/currencies.ts`. */
export const PREDICTION_ASSETS: PredictionAsset[] = [
  { symbol: 'BTC', name: 'Bitcoin', basePrice: 60000, sigma: 0.0006, color: '#f7931a' },
  { symbol: 'ETH', name: 'Ethereum', basePrice: 1700, sigma: 0.0009, color: '#627eea' },
  { symbol: 'SOL', name: 'Solana', basePrice: 75, sigma: 0.0014, color: '#14f195' },
]

const BY_SYMBOL = new Map(PREDICTION_ASSETS.map((a) => [a.symbol, a]))

export function isPredictionAsset(symbol: string): boolean {
  return BY_SYMBOL.has(symbol)
}

export function getPredictionAsset(symbol: string): PredictionAsset {
  const asset = BY_SYMBOL.get(symbol)
  if (!asset) throw new Error(`Unknown prediction asset: ${symbol}`)
  return asset
}

/**
 * The client seed for a round. Rounds are multiplayer, so there is no single
 * player seed to use; instead the seed is public round metadata that was fixed
 * before the server seed was ever revealed. Anyone can reconstruct it.
 */
export function roundClientSeed(asset: string, roundIndex: number): string {
  return `${asset}:${roundIndex}`
}

/** Live path precision — enough for BTC cents and SOL sub-cent prints. */
function round2(value: number): number {
  const abs = Math.abs(value)
  const decimals = abs >= 1000 ? 2 : abs >= 100 ? 3 : abs >= 1 ? 4 : 6
  const f = 10 ** decimals
  return Math.round(value * f) / f
}

/**
 * Box-Muller: turn two uniforms in [0,1) into two independent standard normals.
 * Both outputs are used, so `steps` normals cost `ceil(steps / 2) * 2` uniforms
 * and nothing is thrown away.
 */
function boxMuller(u1: number, u2: number): [number, number] {
  // floats() can return exactly 0 and log(0) is -Infinity; nudge off the floor.
  const radius = Math.sqrt(-2 * Math.log(u1 === 0 ? Number.EPSILON : u1))
  const theta = 2 * Math.PI * u2
  return [radius * Math.cos(theta), radius * Math.sin(theta)]
}

/**
 * The pure half of the walk: uniforms in, price path out. Split from `pricePath`
 * so a browser verifier can drive it from `floatsBrowser` without a server call,
 * the way `lib/games/*` are shared with the fairness page.
 *
 * Each step is `price *= exp(sigma * z)` — a geometric random walk with ZERO
 * drift, and deliberately no `-sigma^2/2` Ito correction either. Both would be
 * defensible in a model of a real asset and both are wrong here: the log return
 * over the round is `sigma * sum(z)`, which is symmetric about zero only while
 * the drift term is exactly zero. Any drift at all tilts P(close > open) away
 * from 50/50, and the 1% edge is priced on the assumption that it is 50/50 (a
 * correct call pays 1.98x). The edge lives in the payout, never in the walk.
 */
export function pathFromFloats(draws: number[], steps: number, startPrice: number, sigma: number): number[] {
  const path: number[] = []
  // Compound on the unrounded price and round only what is emitted, so 2dp
  // rounding cannot accumulate into a drift of its own.
  let price = startPrice
  for (let i = 0; i + 1 < draws.length && path.length < steps; i += 2) {
    for (const z of boxMuller(draws[i], draws[i + 1])) {
      if (path.length >= steps) break
      price *= Math.exp(sigma * z)
      path.push(round2(price))
    }
  }
  return path
}

/**
 * Deterministic price path for one round. Same inputs always give the same
 * array — that is the entire point.
 */
export function pricePath(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  steps: number,
  startPrice: number,
  sigma: number = DEFAULT_SIGMA,
): number[] {
  if (steps <= 0) return []
  const pairs = Math.ceil(steps / 2)
  return pathFromFloats(floats(serverSeed, clientSeed, nonce, pairs * 2), steps, startPrice, sigma)
}

export { round2 as roundPrice }
