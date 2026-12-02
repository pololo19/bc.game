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
  roundClientSeed,
  roundPrice,
  type PredictionAsset,
} from './price-feed'
import { ensureLivePricePoller, getCachedLivePrice } from './live-prices'
import {
  PREDICTION_DURATIONS,
  isPredictionDuration,
  roomKey,
  stepsFor,
  type PredictionDurationConfig,
  type PredictionDurationSec,
} from './prediction-durations'

/**
 * Binary UP/DOWN on live Binance spot prints (BTC/ETH/SOL USDT).
 *
 * Each (asset × duration) is its own table — 5s / 10s / 40s rooms run in
 * parallel, same pattern as BC.Game expiry chips.
 *
 * Round flow:
 *   1. Round opens. openPrice is the live print; chart ticks stream immediately.
 *   2. Betting window — path keeps moving; players call up/down vs open.
 *   3. Lock — betting closed; live ticks continue for the room's duration.
 *   4. Settle — closePrice is the last live print; up/down/flat vs open.
 */

export type PredictionPhase = 'betting' | 'locked' | 'settled'
export type Direction = 'up' | 'down'
/** 'flat' means closePrice === openPrice exactly — a push, not a loss. */
export type Outcome = Direction | 'flat'
export type BetOutcome = 'won' | 'lost' | 'push'

/** @deprecated Prefer per-room config from `prediction-durations`. */
export const PREDICTION_BETTING_MS = 20_000
/** @deprecated Prefer per-room config from `prediction-durations`. */
export const PREDICTION_LOCKED_MS = 40_000
export const PREDICTION_SETTLE_MS = 5_000
export const PREDICTION_TICK_MS = 500
export const PREDICTION_STEPS = (PREDICTION_BETTING_MS + PREDICTION_LOCKED_MS) / PREDICTION_TICK_MS

export {
  PREDICTION_DURATIONS,
  isPredictionDuration,
  type PredictionDurationSec,
} from './prediction-durations'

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
/** Sample / broadcast cadence — keep under tickMs so short rooms stay fluid. */
const TICK_INTERVAL_MS = 100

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
  /** Base symbol, e.g. BTC — not the DB room key. */
  asset: string
  /** Expiry room in seconds: 5 | 10 | 40. */
  durationSec: PredictionDurationSec
  /** In-memory / DB room id, e.g. BTC:5. */
  roomKey: string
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
  /** Ticks elapsed so far. */
  ticks: number[]
  pricePath: number[] | null
  phaseEndsAt: number
  bettingMs: number
  lockedMs: number
  settleMs: number
  tickMs: number
  steps: number
  winMultiplier: number
  players: PredictionPlayer[]
  pool: { up: string; down: string; upCount: number; downCount: number }
  history: PredictionHistoryEntry[]
}

export interface PredictionState {
  assets: PredictionAssetState[]
  durations: PredictionDurationSec[]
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
  duration: PredictionDurationConfig
  roomKey: string
  roundId: string
  roundIndex: number
  hash: string
  /** Withheld from every broadcast until the round is settled. */
  serverSeed: string
  openPrice: number
  phase: PredictionPhase
  phaseEndsAt: number
  /** Wall-clock when the round opened — drives live tick sampling. */
  startedAt: number
  /** Live samples since open, oldest first. */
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
    const assets: PredictionAssetState[] = []
    for (const asset of PREDICTION_ASSETS) {
      for (const duration of PREDICTION_DURATIONS) {
        const state = this.getRoomState(roomKey(asset.symbol, duration.sec))
        if (state) assets.push(state)
      }
    }
    return {
      assets,
      durations: PREDICTION_DURATIONS.map((d) => d.sec),
    }
  }

  getRoomState(key: string): PredictionAssetState | null {
    const live = this.rounds.get(key)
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
      durationSec: live.duration.sec,
      roomKey: live.roomKey,
      name: live.asset.name,
      color: live.asset.color,
      sigma: live.asset.sigma,
      roundId: live.roundId,
      roundIndex: live.roundIndex,
      phase: live.phase,
      hash: live.hash,
      serverSeed: settled ? live.serverSeed : null,
      openPrice: live.openPrice,
      price: ticks.length > 0 ? ticks[ticks.length - 1]! : live.openPrice,
      closePrice: live.closePrice,
      outcome: live.outcome,
      ticks,
      pricePath: settled ? live.path : null,
      phaseEndsAt: live.phaseEndsAt,
      bettingMs: live.duration.bettingMs,
      lockedMs: live.duration.lockedMs,
      settleMs: live.duration.settleMs,
      tickMs: live.duration.tickMs,
      steps: stepsFor(live.duration),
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
      history: this.history.get(live.roomKey) ?? [],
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

  /** Stop the interval — used on HMR so a fresh engine can boot. */
  dispose() {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  private async boot() {
    // Any round left mid-flight by a restart is abandoned rather than resumed;
    // its bets are refunded so nobody loses money to a deploy.
    ensureLivePricePoller()
    await this.refundOrphans()
    await this.loadHistory()
    for (const asset of PREDICTION_ASSETS) {
      for (const duration of PREDICTION_DURATIONS) {
        await this.startRound(asset, duration)
      }
    }
    this.timer = setInterval(() => {
      void this.tick()
    }, TICK_INTERVAL_MS)
  }

  private async loadHistory() {
    for (const asset of PREDICTION_ASSETS) {
      for (const duration of PREDICTION_DURATIONS) {
        const key = roomKey(asset.symbol, duration.sec)
        const rows = await prisma.predictionRound.findMany({
          where: { asset: key, status: 'settled', closePrice: { not: null } },
          orderBy: { roundIndex: 'desc' },
          take: HISTORY_LIMIT,
        })
        this.history.set(
          key,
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

  private async startRound(
    asset: PredictionAsset,
    duration: PredictionDurationConfig,
  ): Promise<void> {
    const key = roomKey(asset.symbol, duration.sec)
    const existing = this.rounds.get(key)
    if (existing && existing.phase !== 'settled') return
    // Drop a settled room so a failed recreate can retry cleanly next tick.
    if (existing) this.rounds.delete(key)

    const livePrint = getCachedLivePrice(asset.symbol)
    const now = Date.now()
    const lockAt = new Date(now + duration.bettingMs)
    const settleAt = new Date(now + duration.bettingMs + duration.lockedMs)

    const last = await prisma.predictionRound.findFirst({
      where: { asset: key },
      orderBy: { roundIndex: 'desc' },
      select: { roundIndex: true, openPrice: true, closePrice: true },
    })
    const carried = last?.closePrice ?? last?.openPrice ?? asset.basePrice
    const openPrice = roundPrice(livePrint > 0 ? livePrint : carried)

    let created: {
      id: string
      hash: string
      roundIndex: number
      openPrice: number
      serverSeed: string
    } | null = null
    let nextIndex = (last?.roundIndex ?? -1) + 1
    for (let attempt = 0; attempt < 5; attempt++) {
      const serverSeed = generateServerSeed()
      try {
        created = await prisma.predictionRound.create({
          data: {
            asset: key,
            roundIndex: nextIndex,
            serverSeed,
            hash: hashServerSeed(serverSeed),
            status: 'betting',
            openPrice,
            lockAt,
            settleAt,
          },
        })
        break
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002' &&
          attempt < 4
        ) {
          nextIndex += 1
          continue
        }
        throw error
      }
    }
    if (!created) return

    this.rounds.set(key, {
      asset,
      duration,
      roomKey: key,
      roundId: created.id,
      roundIndex: created.roundIndex,
      hash: created.hash,
      serverSeed: created.serverSeed,
      openPrice: created.openPrice,
      phase: 'betting',
      phaseEndsAt: lockAt.getTime(),
      startedAt: now,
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
          console.error('[predictions] tick failed', live.roomKey, error)
        }
      }
    } finally {
      this.ticking = false
    }
  }

  private async advance(live: LiveRound, now: number) {
    if (live.phase === 'betting' || live.phase === 'locked') {
      const grew = this.sampleLive(live, now)
      if (grew) this.broadcast()

      if (live.phase === 'betting' && now >= live.phaseEndsAt) {
        await this.lock(live)
        return
      }
      if (live.phase === 'locked' && now >= live.phaseEndsAt) {
        await this.settle(live)
        return
      }
      return
    }

    if (live.phase === 'settled' && now >= live.phaseEndsAt) {
      await this.startRound(live.asset, live.duration)
    }
  }

  /** Append live prints so the chart never freezes during betting or run. */
  private sampleLive(live: LiveRound, now: number): boolean {
    const elapsed = Math.max(0, now - live.startedAt)
    const maxSteps = stepsFor(live.duration)
    const expected = Math.min(
      maxSteps,
      Math.max(1, Math.floor(elapsed / live.duration.tickMs) + 1),
    )
    if (expected <= live.path.length) return false

    let price = roundPrice(getCachedLivePrice(live.asset.symbol))
    if (!(price > 0)) {
      price = live.path[live.path.length - 1] ?? live.openPrice
    }

    while (live.path.length < expected) {
      live.path.push(price)
    }
    live.revealed = live.path.length
    return true
  }

  private async lock(live: LiveRound) {
    await prisma.predictionRound.update({ where: { id: live.roundId }, data: { status: 'locked' } })

    live.phase = 'locked'
    live.phaseEndsAt = Date.now() + live.duration.lockedMs
    this.broadcast()
  }

  private async settle(live: LiveRound) {
    this.sampleLive(live, Date.now())
    const lastLive = roundPrice(getCachedLivePrice(live.asset.symbol))
    const closePrice =
      lastLive > 0
        ? lastLive
        : live.path.length > 0
          ? live.path[live.path.length - 1]!
          : live.openPrice
    if (live.path.length === 0 || live.path[live.path.length - 1] !== closePrice) {
      live.path.push(closePrice)
      live.revealed = live.path.length
    }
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
                durationSec: live.duration.sec,
                roomKey: live.roomKey,
                roundIndex: live.roundIndex,
                direction,
                openPrice: live.openPrice,
                closePrice,
                outcome,
                result,
                hash: live.hash,
                serverSeed: live.serverSeed,
                clientSeed: roundClientSeed(live.roomKey, live.roundIndex),
                sigma: live.asset.sigma,
                steps: stepsFor(live.duration),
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
    live.revealed = stepsFor(live.duration)
    live.closePrice = closePrice
    live.outcome = outcome
    live.phaseEndsAt = Date.now() + live.duration.settleMs

    const entry: PredictionHistoryEntry = {
      roundIndex: live.roundIndex,
      openPrice: live.openPrice,
      closePrice,
      outcome,
      hash: live.hash,
      serverSeed: live.serverSeed,
    }
    this.history.set(live.roomKey, [entry, ...(this.history.get(live.roomKey) ?? [])].slice(0, HISTORY_LIMIT))
    this.broadcast()
  }

  /** Place a bet during the betting phase. One per user per round. */
  async placeBet(params: {
    userId: string
    username: string
    asset: string
    durationSec?: number
    currency: string
    stake: bigint
    direction: Direction
  }) {
    await this.ensureRunning()

    if (!isPredictionAsset(params.asset)) throw new PredictionError(`Unknown asset: ${params.asset}`)
    const durationSec = params.durationSec ?? 40
    if (!isPredictionDuration(durationSec)) {
      throw new PredictionError(`Unsupported duration: ${durationSec}s`)
    }
    if (!isCurrency(params.currency)) throw new PredictionError(`Unsupported currency: ${params.currency}`)
    if (params.stake < MIN_STAKE) {
      throw new PredictionError(`Minimum stake is ${fromMinor(MIN_STAKE, params.currency)} ${params.currency}`)
    }

    const key = roomKey(params.asset, durationSec)
    const live = this.rounds.get(key)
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
      durationSec: live.duration.sec,
      roomKey: live.roomKey,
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

function outcomeOf(openPrice: number, closePrice: number): Outcome {
  if (closePrice > openPrice) return 'up'
  if (closePrice < openPrice) return 'down'
  return 'flat'
}

function isPresent<T>(value: T | null): value is T {
  return value !== null
}

export { getPredictionAsset, PREDICTION_ASSETS }

// One engine per process — pinned to globalThis so it survives route duplication.
// In dev, replace on HMR so live-price / timing changes take effect.
const globalForPredictions = globalThis as unknown as { predictionEngine?: PredictionEngine }

if (process.env.NODE_ENV !== 'production' && globalForPredictions.predictionEngine) {
  globalForPredictions.predictionEngine.dispose?.()
  globalForPredictions.predictionEngine = undefined
}

export const predictionEngine = (globalForPredictions.predictionEngine ??= new PredictionEngine())
