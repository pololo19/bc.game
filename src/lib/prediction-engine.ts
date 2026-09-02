import 'server-only'
import { Prisma } from '@prisma/client'
import { prisma } from './db'
import { credit, debit, trackWager } from './wallet'
import { publish } from './events'
import { HOUSE_EDGE } from './constants'
import { UNIT, formatUsd, fromMinor, isCurrency, toUsdMinor } from './currencies'
import { generateServerSeed, hashServerSeed } from './provably-fair'
import {
  PREDICTION_ASSETS,
  getPredictionAsset,
  isPredictionAsset,
  pricePath,
  roundClientSeed,
  roundPrice,
  type PredictionAsset,
} from './price-feed'

/**
 * Binary UP/DOWN price prediction on the simulated feed in `lib/price-feed.ts`.
 *
 * Structurally this is the crash engine with three concurrent tables instead of
 * one: a singleton pinned to globalThis, a single interval driving every round,
 * phases advanced off wall-clock deadlines, and orphaned bets refunded on boot.
 *
 * Fairness, in order:
 *   1. Round opens. serverSeed is generated and only sha256(serverSeed) is
 *      published. The price is quoted flat at the previous round's close.
 *   2. Bets go in for 20s. Nobody, house included, can know the path.
 *   3. Lock. openPrice is stamped and the path is derived from the committed
 *      seed — after the money is in, so it cannot respond to it.
 *   4. 40s of ticking. Only the ticks already elapsed are broadcast.
 *   5. Settle. closePrice, the full path and the serverSeed are all revealed,
 *      so any player can recompute the round from scratch.
 */

export type PredictionPhase = 'betting' | 'locked' | 'settled'
export type Direction = 'up' | 'down'
/** 'flat' means closePrice === openPrice exactly — a push, not a loss. */
export type Outcome = Direction | 'flat'
export type BetOutcome = 'won' | 'lost' | 'push'

export const PREDICTION_BETTING_MS = 20_000
export const PREDICTION_LOCKED_MS = 40_000
export const PREDICTION_SETTLE_MS = 5_000
/** One simulated price every 500ms → 80 ticks across the locked phase. */
export const PREDICTION_TICK_MS = 500
export const PREDICTION_STEPS = PREDICTION_LOCKED_MS / PREDICTION_TICK_MS

/**
 * A correct call pays 1.98x. The market is an honest coin flip (see the zero
 * drift note in price-feed.ts), so a fair binary would pay 2x; 2 * (1 - 0.01)
 * is the same 1% edge every other game in this casino charges, taken in the
 * price rather than by bending the RNG.
 *
 * A dead-flat close is refunded in full. Ties are rare but they are not the
 * player's fault, and pocketing them would push the real edge above 1% by
 * however often they happen — which is exactly the kind of silent extra margin
 * this codebase does not take.
 */
export const PREDICTION_WIN_MULTIPLIER = 2 * (1 - HOUSE_EDGE)

export const MIN_STAKE = UNIT / 10_000n // 0.0001, same floor as the instant games

const HISTORY_LIMIT = 30
const TICK_INTERVAL_MS = 250

export interface PredictionPlayer {
  username: string
  currency: string
  stake: string
  direction: Direction
  payout: string
  result: BetOutcome | null
}

export interface PredictionHistoryEntry {
  roundIndex: number
  openPrice: number
  closePrice: number
  outcome: Outcome
  hash: string
  /** Revealed — a settled round has nothing left to hide. */
  serverSeed: string
}

export interface PredictionAssetState {
  asset: string
  name: string
  color: string
  sigma: number
  roundId: string
  roundIndex: number
  phase: PredictionPhase
  /** Commitment for the round in play — verifiable once the seed is revealed. */
  hash: string
  serverSeed: string | null
  openPrice: number
  /** Latest revealed tick, or openPrice while betting. */
  price: number
  closePrice: number | null
  outcome: Outcome | null
  /** Ticks elapsed so far. The rest of the path stays server-side until settle. */
  ticks: number[]
  pricePath: number[] | null
  phaseEndsAt: number
  tickMs: number
  steps: number
  winMultiplier: number
  players: PredictionPlayer[]
  pool: { up: string; down: string; upCount: number; downCount: number }
  history: PredictionHistoryEntry[]
}

export interface PredictionState {
  assets: PredictionAssetState[]
}

export class PredictionError extends Error {
  status = 400
}

interface LivePlayer extends PredictionPlayer {
  betId: string
  userId: string
  stakeMinor: bigint
}

interface LiveRound {
  asset: PredictionAsset
  roundId: string
  roundIndex: number
  hash: string
  /** Withheld from every broadcast until the round is settled. */
  serverSeed: string
  openPrice: number
  phase: PredictionPhase
  phaseEndsAt: number
  /** Empty until lock; sliced to `revealed` on the way out. */
  path: number[]
  revealed: number
  closePrice: number | null
  outcome: Outcome | null
  players: Map<string, LivePlayer>
}

/** Payout for a winning call. Scaled through an integer so no float touches a balance. */
function winPayout(stake: bigint): bigint {
  return (stake * BigInt(Math.round(PREDICTION_WIN_MULTIPLIER * 100))) / 100n
}

class PredictionEngine {
  private rounds = new Map<string, LiveRound>()
  private history = new Map<string, PredictionHistoryEntry[]>()
  private timer: ReturnType<typeof setInterval> | null = null
  private starting: Promise<void> | null = null
  private ticking = false
  private listeners = new Set<(state: PredictionState) => void>()

  getState(): PredictionState {
    return { assets: PREDICTION_ASSETS.map((a) => this.getAssetState(a.symbol)).filter(isPresent) }
  }

  getAssetState(symbol: string): PredictionAssetState | null {
    const live = this.rounds.get(symbol)
    if (!live) return null

    const ticks = live.path.slice(0, live.revealed)
    const settled = live.phase === 'settled'
    const players = [...live.players.values()]

    let upUsd = 0n
    let downUsd = 0n
    let upCount = 0
    let downCount = 0
    for (const p of players) {
      // Stakes arrive in any currency, so the pool is only meaningful normalised.
      const usd = toUsdMinor(p.stakeMinor, p.currency)
      if (p.direction === 'up') {
        upUsd += usd
        upCount++
      } else {
        downUsd += usd
        downCount++
      }
    }

    return {
      asset: live.asset.symbol,
      name: live.asset.name,
      color: live.asset.color,
      sigma: live.asset.sigma,
      roundId: live.roundId,
      roundIndex: live.roundIndex,
      phase: live.phase,
      hash: live.hash,
      serverSeed: settled ? live.serverSeed : null,
      openPrice: live.openPrice,
      price: ticks.length > 0 ? ticks[ticks.length - 1] : live.openPrice,
      closePrice: live.closePrice,
      outcome: live.outcome,
      ticks,
      pricePath: settled ? live.path : null,
      phaseEndsAt: live.phaseEndsAt,
      tickMs: PREDICTION_TICK_MS,
      steps: PREDICTION_STEPS,
      winMultiplier: PREDICTION_WIN_MULTIPLIER,
      players: players.map((p) => ({
        username: p.username,
        currency: p.currency,
        stake: p.stake,
        direction: p.direction,
        payout: p.payout,
        result: p.result,
      })),
      pool: { up: formatUsd(upUsd), down: formatUsd(downUsd), upCount, downCount },
      history: this.history.get(symbol) ?? [],
    }
  }

  /** Idempotent — every entry point calls this, only the first does the work. */
  async ensureRunning(): Promise<void> {
    if (this.timer) return
    if (this.starting) return this.starting
    this.starting = this.boot().finally(() => {
      this.starting = null
    })
    return this.starting
  }

  /** Local pub/sub for the SSE route. Returns an unsubscribe function. */
  subscribe(listener: (state: PredictionState) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private async boot() {
    // Any round left mid-flight by a restart is abandoned rather than resumed;
    // its bets are refunded so nobody loses money to a deploy.
    await this.refundOrphans()
    await this.loadHistory()
    for (const asset of PREDICTION_ASSETS) await this.startRound(asset)
    this.timer = setInterval(() => {
      void this.tick()
    }, TICK_INTERVAL_MS)
  }

  private async loadHistory() {
    for (const asset of PREDICTION_ASSETS) {
      const rows = await prisma.predictionRound.findMany({
        where: { asset: asset.symbol, status: 'settled', closePrice: { not: null } },
        orderBy: { roundIndex: 'desc' },
        take: HISTORY_LIMIT,
      })
      this.history.set(
        asset.symbol,
        rows.map((r) => ({
          roundIndex: r.roundIndex,
          openPrice: r.openPrice,
          closePrice: r.closePrice as number,
          outcome: outcomeOf(r.openPrice, r.closePrice as number),
          hash: r.hash,
          serverSeed: r.serverSeed,
        })),
      )
    }
  }

  private async refundOrphans() {
    const stuck = await prisma.predictionRound.findMany({
      where: { status: { in: ['betting', 'locked'] } },
      include: { bets: { where: { settled: false } } },
    })
    for (const round of stuck) {
      for (const bet of round.bets) {
        await prisma.$transaction(async (tx) => {
          const claimed = await tx.predictionBet.updateMany({
            where: { id: bet.id, settled: false },
            data: { settled: true, payout: bet.stake, result: 'push' },
          })
          if (claimed.count === 0) return
          await credit(tx, bet.userId, bet.currency, bet.stake, 'payout', bet.id)
        })
      }
      // No closePrice: this round never reached a settlement, and pretending it
      // did would put an unverifiable number in the history.
      await prisma.predictionRound.update({
        where: { id: round.id },
        data: { status: 'settled', settledAt: new Date() },
      })
    }
  }

  private async startRound(asset: PredictionAsset): Promise<void> {
    const last = await prisma.predictionRound.findFirst({
      where: { asset: asset.symbol },
      orderBy: { roundIndex: 'desc' },
      select: { roundIndex: true, openPrice: true, closePrice: true },
    })

    const roundIndex = (last?.roundIndex ?? -1) + 1
    // Carry on from where the last round finished so the chart is continuous.
    // An orphaned round has no close, so fall back to the price it opened at.
    const carried = last?.closePrice ?? last?.openPrice ?? asset.basePrice
    const openPrice = roundPrice(anchor(carried, asset.basePrice))

    const serverSeed = generateServerSeed()
    const now = Date.now()
    const lockAt = new Date(now + PREDICTION_BETTING_MS)
    const settleAt = new Date(now + PREDICTION_BETTING_MS + PREDICTION_LOCKED_MS)

    const round = await prisma.predictionRound.create({
      data: {
        asset: asset.symbol,
        roundIndex,
        serverSeed,
        hash: hashServerSeed(serverSeed),
        status: 'betting',
        openPrice,
        lockAt,
        settleAt,
        // pricePath stays "[]" in the database until the round settles.
      },
    })

    this.rounds.set(asset.symbol, {
      asset,
      roundId: round.id,
      roundIndex,
      hash: round.hash,
      serverSeed,
      openPrice,
      phase: 'betting',
      phaseEndsAt: lockAt.getTime(),
      path: [],
      revealed: 0,
      closePrice: null,
      outcome: null,
      players: new Map(),
    })
    this.broadcast()
  }

  private async tick() {
    if (this.ticking) return
    this.ticking = true
    try {
      const now = Date.now()
      for (const live of [...this.rounds.values()]) {
        try {
          await this.advance(live, now)
        } catch (error) {
          // One asset failing must not stall the other two.
          console.error('[predictions] tick failed', live.asset.symbol, error)
        }
      }
    } finally {
      this.ticking = false
    }
  }

  private async advance(live: LiveRound, now: number) {
    if (live.phase === 'betting') {
      if (now >= live.phaseEndsAt) await this.lock(live)
      return
    }

    if (live.phase === 'locked') {
      if (now >= live.phaseEndsAt) {
        await this.settle(live)
        return
      }
      const elapsed = now - (live.phaseEndsAt - PREDICTION_LOCKED_MS)
      const revealed = Math.min(PREDICTION_STEPS, Math.max(0, Math.floor(elapsed / PREDICTION_TICK_MS)))
      if (revealed !== live.revealed) {
        live.revealed = revealed
        this.broadcast()
      }
      return
    }

    if (live.phase === 'settled' && now >= live.phaseEndsAt) {
      await this.startRound(live.asset)
    }
  }

  private async lock(live: LiveRound) {
    // Derived now, from a seed committed before the first bet: the path cannot
    // react to how the money went in, and the price was quoted flat through the
    // betting window so openPrice is unambiguous.
    live.path = pricePath(
      live.serverSeed,
      roundClientSeed(live.asset.symbol, live.roundIndex),
      live.roundIndex,
      PREDICTION_STEPS,
      live.openPrice,
      live.asset.sigma,
    )

    await prisma.predictionRound.update({ where: { id: live.roundId }, data: { status: 'locked' } })

    live.phase = 'locked'
    live.revealed = 0
    live.phaseEndsAt = Date.now() + PREDICTION_LOCKED_MS
    this.broadcast()
  }

  private async settle(live: LiveRound) {
    const closePrice = live.path.length > 0 ? live.path[live.path.length - 1] : live.openPrice
    const outcome = outcomeOf(live.openPrice, closePrice)

    // Reveal the seed and the whole path together with the result.
    await prisma.predictionRound.update({
      where: { id: live.roundId },
      data: {
        status: 'settled',
        closePrice,
        pricePath: JSON.stringify(live.path),
        settledAt: new Date(),
      },
    })

    const open = await prisma.predictionBet.findMany({ where: { roundId: live.roundId, settled: false } })
    for (const bet of open) {
      const direction = bet.direction as Direction
      const result: BetOutcome = outcome === 'flat' ? 'push' : direction === outcome ? 'won' : 'lost'
      const payout = result === 'won' ? winPayout(bet.stake) : result === 'push' ? bet.stake : 0n
      const multiplier = result === 'won' ? PREDICTION_WIN_MULTIPLIER : result === 'push' ? 1 : 0

      try {
        // Stake was debited at placement; this transaction closes the bet,
        // returns the money and writes the feed row as one atomic step.
        await prisma.$transaction(async (tx) => {
          const claimed = await tx.predictionBet.updateMany({
            where: { id: bet.id, settled: false },
            data: { settled: true, payout, result },
          })
          if (claimed.count === 0) return
          if (payout > 0n) await credit(tx, bet.userId, bet.currency, payout, 'payout', bet.id)
          await tx.bet.create({
            data: {
              userId: bet.userId,
              game: 'prediction',
              currency: bet.currency,
              wager: bet.stake,
              payout,
              multiplier,
              profit: payout - bet.stake,
              won: result === 'won',
              nonce: live.roundIndex,
              state: JSON.stringify({
                asset: live.asset.symbol,
                roundIndex: live.roundIndex,
                direction,
                openPrice: live.openPrice,
                closePrice,
                outcome,
                result,
                hash: live.hash,
                serverSeed: live.serverSeed,
                clientSeed: roundClientSeed(live.asset.symbol, live.roundIndex),
                sigma: live.asset.sigma,
                steps: PREDICTION_STEPS,
              }),
            },
          })
        })
      } catch (error) {
        console.error('[predictions] settle failed', bet.id, error)
        continue
      }

      const player = live.players.get(bet.userId)
      if (player) {
        player.result = result
        player.payout = fromMinor(payout, bet.currency)
      }

      if (result === 'won') {
        publish('bets', {
          id: bet.id,
          username: player?.username ?? 'player',
          game: 'prediction',
          currency: bet.currency,
          wager: fromMinor(bet.stake, bet.currency),
          multiplier,
          payout: fromMinor(payout, bet.currency),
          profit: fromMinor(payout - bet.stake, bet.currency),
          won: true,
          at: Date.now(),
        })
      }
    }

    live.phase = 'settled'
    live.revealed = PREDICTION_STEPS
    live.closePrice = closePrice
    live.outcome = outcome
    live.phaseEndsAt = Date.now() + PREDICTION_SETTLE_MS

    const entry: PredictionHistoryEntry = {
      roundIndex: live.roundIndex,
      openPrice: live.openPrice,
      closePrice,
      outcome,
      hash: live.hash,
      serverSeed: live.serverSeed,
    }
    const symbol = live.asset.symbol
    this.history.set(symbol, [entry, ...(this.history.get(symbol) ?? [])].slice(0, HISTORY_LIMIT))
    this.broadcast()
  }

  /** Place a bet during the betting phase. One per user per round. */
  async placeBet(params: {
    userId: string
    username: string
    asset: string
    currency: string
    stake: bigint
    direction: Direction
  }) {
    await this.ensureRunning()

    if (!isPredictionAsset(params.asset)) throw new PredictionError(`Unknown asset: ${params.asset}`)
    if (!isCurrency(params.currency)) throw new PredictionError(`Unsupported currency: ${params.currency}`)
    if (params.stake < MIN_STAKE) {
      throw new PredictionError(`Minimum stake is ${fromMinor(MIN_STAKE, params.currency)} ${params.currency}`)
    }

    const live = this.rounds.get(params.asset)
    if (!live) throw new PredictionError('Round not ready')
    if (live.phase !== 'betting') throw new PredictionError('Betting is closed for this round')
    if (live.players.has(params.userId)) throw new PredictionError('You already have a bet this round')

    let bet
    try {
      bet = await prisma.$transaction(async (tx) => {
        await debit(tx, params.userId, params.currency, params.stake, 'wager')
        await trackWager(tx, params.userId, params.currency, params.stake)
        return tx.predictionBet.create({
          data: {
            roundId: live.roundId,
            userId: params.userId,
            currency: params.currency,
            stake: params.stake,
            direction: params.direction,
          },
        })
      })
    } catch (error) {
      // The (roundId, userId) unique index is the real guard against a
      // double-click racing past the in-memory check.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new PredictionError('You already have a bet this round')
      }
      throw error
    }

    live.players.set(params.userId, {
      betId: bet.id,
      userId: params.userId,
      username: params.username,
      currency: params.currency,
      stakeMinor: params.stake,
      stake: fromMinor(params.stake, params.currency),
      direction: params.direction,
      payout: '0',
      result: null,
    })
    this.broadcast()

    return {
      betId: bet.id,
      asset: live.asset.symbol,
      roundIndex: live.roundIndex,
      hash: live.hash,
      direction: params.direction,
      openPrice: live.openPrice,
      potentialPayout: fromMinor(winPayout(params.stake), params.currency),
      lockAt: live.phaseEndsAt,
    }
  }

  private broadcast() {
    const snapshot = this.getState()
    for (const listener of this.listeners) {
      try {
        listener(snapshot)
      } catch {
        // A broken client stream must not take down the engine.
      }
    }
  }
}

/** How far the simulated price may wander from its base before it is reset. */
const PRICE_BAND = 4

/**
 * A driftless walk wanders. Left alone for weeks of uptime a price will end up
 * at some multiple, or some fraction, of where it started and stop looking like
 * a market at all, so if it leaves a 4x band the simulation restarts from the
 * asset's base price.
 *
 * This is cosmetic and it cannot move anybody's odds. It runs only BETWEEN
 * rounds, before the next round's openPrice is committed and before a single
 * bet is taken, and every round's walk is symmetric about whatever open it is
 * handed. Nudging the price back *during* a round — mean reversion — is the
 * dishonest version of this: it would make one direction likelier than the
 * other, which is precisely what the zero-drift rule exists to prevent.
 */
function anchor(carried: number, basePrice: number): number {
  if (carried > basePrice * PRICE_BAND || carried < basePrice / PRICE_BAND) return basePrice
  return carried
}

function outcomeOf(openPrice: number, closePrice: number): Outcome {
  if (closePrice > openPrice) return 'up'
  if (closePrice < openPrice) return 'down'
  return 'flat'
}

function isPresent<T>(value: T | null): value is T {
  return value !== null
}

export { getPredictionAsset, PREDICTION_ASSETS }

// One engine per process — pinned to globalThis so it survives HMR in dev and any
// per-route module duplication in production.
const globalForPredictions = globalThis as unknown as { predictionEngine?: PredictionEngine }
export const predictionEngine = (globalForPredictions.predictionEngine ??= new PredictionEngine())
