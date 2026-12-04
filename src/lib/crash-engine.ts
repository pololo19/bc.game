import 'server-only'
import { Prisma } from '@prisma/client'
import { prisma } from './db'
import { credit, debit, trackWager } from './wallet'
import { publish } from './events'
import { fromMinor, isCurrency, toUsdMinor } from './currencies'
import { CRASH_BETTING_MS, CRASH_SETTLE_MS, CRASH_CHAIN_LENGTH, multiplierAt } from './games/crash'
import {
  TRENBALL_PICKS,
  isTrenballPick,
  trenballMultiplier,
  trenballPayout,
  trenballWins,
  type TrenballPick,
} from './games/trenball'
import { buildCrashChain, crashPointFromSeed, hashSeed } from './crash-chain'

export type CrashPhase = 'betting' | 'running' | 'crashed'

export interface CrashPlayer {
  username: string
  currency: string
  wager: string
  autoCashout: number | null
  cashedOutAt: number | null
  payout: string
}

/**
 * A trenball side bet on the round. `payout` stays "0" and `won` stays false until
 * the round busts — the crash point is what settles them, so neither field means
 * anything before `phase` is 'crashed'.
 */
export interface CrashTrenballBet {
  username: string
  currency: string
  wager: string
  pick: TrenballPick
  payout: string
  won: boolean
}

/** Round-wide stake on one pick, for the bars above the betting buttons. */
export interface CrashTrenballTotal {
  /** How many players are on this pick this round. */
  count: number
  /**
   * Combined stake across every currency, normalised to USD display units
   * ("0.00"). Summed here rather than client-side because each client only
   * knows its own currency's rate.
   */
  staked: string
}

/** Always all four picks, even at zero, so the UI can render four bars unconditionally. */
export type CrashTrenballTotals = Record<TrenballPick, CrashTrenballTotal>

export interface CrashState {
  roundId: string
  roundIndex: number
  phase: CrashPhase
  /** Commitment for the round in play — verifiable once the seed is revealed. */
  hash: string
  multiplier: number
  crashPoint: number | null
  serverSeed: string | null
  phaseEndsAt: number
  players: CrashPlayer[]
  /** Trenball bets on this round, classic bets excluded. */
  trenball: CrashTrenballBet[]
  /** Staked per pick this round. Always all four keys. */
  trenballTotals: CrashTrenballTotals
  /**
   * Settled rounds, newest first. Carries each round's published commitment so
   * the history strip can offer the hash for verification without a second call.
   */
  history: CrashHistoryRound[]
  /**
   * Server clock at the moment this snapshot was built. The client subtracts its
   * own `Date.now()` to recover the skew, so a countdown drawn from
   * `phaseEndsAt` is right even on a machine whose clock is minutes out.
   */
  now: number
}

/** One settled round, as the history strip and the fairness modal read it. */
export interface CrashHistoryRound {
  roundIndex: number
  crashPoint: number
  hash: string
}

/** Rounds kept in the live strip. */
const HISTORY_LIMIT = 30

function emptyTrenballTotals(): CrashTrenballTotals {
  // Written out rather than built from TRENBALL_PICKS so a fifth pick is a type
  // error here instead of a key the UI silently reads as undefined.
  return {
    crash: { count: 0, staked: '0.00' },
    red: { count: 0, staked: '0.00' },
    green: { count: 0, staked: '0.00' },
    moon: { count: 0, staked: '0.00' },
  }
}

/** One bet per (user, pick) per round, so the pick is part of the key. */
function trenballKey(userId: string, pick: TrenballPick): string {
  return `${userId}:${pick}`
}

interface TrenballEntry extends CrashTrenballBet {
  /** Precomputed at placement so the per-tick snapshot stays cheap. */
  usdMinor: bigint
}

class CrashEngine {
  private pendingPlacements = 0
  private state: CrashState | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private starting: Promise<void> | null = null
  private history: CrashHistoryRound[] = []
  private players = new Map<string, { betId: string; userId: string } & CrashPlayer>()
  private trenballBets = new Map<string, TrenballEntry>()

  getState(): CrashState | null {
    if (!this.state) return null
    const trenball: CrashTrenballBet[] = []
    const trenballTotals = emptyTrenballTotals()
    const staked: Record<TrenballPick, bigint> = { crash: 0n, red: 0n, green: 0n, moon: 0n }

    for (const entry of this.trenballBets.values()) {
      trenball.push({
        username: entry.username,
        currency: entry.currency,
        wager: entry.wager,
        pick: entry.pick,
        payout: entry.payout,
        won: entry.won,
      })
      trenballTotals[entry.pick].count++
      staked[entry.pick] += entry.usdMinor
    }
    for (const pick of TRENBALL_PICKS) {
      trenballTotals[pick].staked = fromMinor(staked[pick], 'USDT')
    }

    return {
      ...this.state,
      players: [...this.players.values()],
      trenball,
      trenballTotals,
      history: this.history,
      now: Date.now(),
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

  private async boot() {
    await this.ensureChain()
    // Any round left mid-flight by a restart is abandoned rather than resumed;
    // its bets are refunded so nobody loses money to a deploy. Closing those out
    // BEFORE the strip is read means an abandoned round still shows up in it.
    await this.refundOrphans()
    await this.loadHistory()
    await this.nextRound()
    this.timer = setInterval(() => {
      void this.tick()
    }, 100)
  }

  /**
   * Rebuild the strip from the database so a restart does not look like the game
   * has never been played. Same shape and order the live pushes use.
   */
  private async loadHistory() {
    const rounds = await prisma.crashRound.findMany({
      where: { status: 'crashed' },
      orderBy: { roundIndex: 'desc' },
      take: HISTORY_LIMIT,
      select: { roundIndex: true, crashPoint: true, hash: true },
    })
    this.history = rounds
  }

  private async ensureChain() {
    const pending = await prisma.crashRound.count({ where: { status: 'pending' } })
    if (pending > 0) return

    const highest = await prisma.crashRound.findFirst({
      orderBy: { roundIndex: 'desc' },
      select: { roundIndex: true },
    })
    const offset = (highest?.roundIndex ?? -1) + 1
    const chain = buildCrashChain(CRASH_CHAIN_LENGTH)

    await prisma.crashRound.createMany({
      data: chain.map((serverSeed, i) => ({
        roundIndex: offset + i,
        serverSeed,
        hash: hashSeed(serverSeed),
        crashPoint: crashPointFromSeed(serverSeed),
      })),
    })
  }

  /**
   * An unsettled bet at boot is orphaned by definition — the engine has no
   * in-memory record of it, so nothing will ever cash it out or settle it. That
   * covers a round caught mid-flight, one still taking bets when the process
   * died, and one whose settlement loop was interrupted. All of them are
   * refunded, and the query is deliberately mode-agnostic so trenball colour
   * bets come back with the classic ones.
   */
  private async refundOrphans() {
    const stuck = await prisma.crashRound.findMany({
      where: { bets: { some: { settled: false } } },
      include: { bets: { where: { settled: false } } },
    })
    for (const round of stuck) {
      for (const bet of round.bets) {
        await prisma.$transaction(async (tx) => {
          // Claim first: a refund that races anything else must not double-credit.
          const claimed = await tx.crashBet.updateMany({
            where: { id: bet.id, settled: false },
            data: { settled: true, payout: bet.wager },
          })
          if (claimed.count === 0) return
          await credit(tx, bet.userId, bet.currency, bet.wager, 'payout', bet.id)
        })
      }
    }

    // The query above only sees rounds that still owe somebody money, so a round
    // abandoned after its last player cashed out — or one nobody bet on — would
    // otherwise sit at 'running' forever: never replayed, never in the history.
    // A pending round is left alone: it was never revealed, so it stays in the
    // chain and gets played later.
    await prisma.crashRound.updateMany({
      where: { status: 'running' },
      data: { status: 'crashed', crashedAt: new Date() },
    })
  }

  private async nextRound(): Promise<void> {
    const round = await prisma.crashRound.findFirst({
      where: { status: 'pending' },
      orderBy: { roundIndex: 'asc' },
    })
    if (!round) {
      await this.ensureChain()
      return this.nextRound()
    }

    this.players.clear()
    this.trenballBets.clear()
    this.state = {
      roundId: round.id,
      roundIndex: round.roundIndex,
      phase: 'betting',
      hash: round.hash,
      multiplier: 1,
      crashPoint: null,
      serverSeed: null,
      phaseEndsAt: Date.now() + CRASH_BETTING_MS,
      players: [],
      trenball: [],
      trenballTotals: emptyTrenballTotals(),
      history: this.history,
      now: Date.now(),
    }
    this.broadcast()
  }

  /**
   * Serialises the loop. A tick does database work — starting a round, settling a
   * table — and on a slow write that outlasts the 100ms interval the next tick
   * would re-enter it: `phase` is only advanced at the END of `crash()`, so a
   * second pass would see the same busted round and settle it (and push it into
   * the history strip) twice. Skipping the overlapping tick costs nothing; the
   * next one is 100ms away.
   */
  private ticking = false

  private dbErrorLoggedAt = 0

  private async tick() {
    if (this.ticking) return
    this.ticking = true
    try {
      await this.step()
    } catch (error) {
      // Remote DB blips must not become unhandledRejection spam every 100ms.
      const now = Date.now()
      if (now - this.dbErrorLoggedAt > 15_000) {
        this.dbErrorLoggedAt = now
        const message = error instanceof Error ? error.message : String(error)
        console.error('[crash] tick failed:', message.split('\n')[0])
      }
    } finally {
      this.ticking = false
    }
  }

  private async step() {
    const state = this.state
    if (!state) return
    const now = Date.now()

    if (state.phase === 'betting') {
      this.broadcast()
      if (this.pendingPlacements > 0) return
      if (now >= state.phaseEndsAt) {
        const round = await prisma.crashRound.update({
          where: { id: state.roundId },
          data: { status: 'running', startedAt: new Date() },
        })
        state.phase = 'running'
        state.phaseEndsAt = now
        // Kept server-side until the bust so it can't leak to a client.
        this.currentCrashPoint = round.crashPoint
        this.runningSince = now
        this.broadcast()
      }
      return
    }

    if (state.phase === 'running') {
      const elapsed = now - this.runningSince
      const current = multiplierAt(elapsed)

      if (current >= this.currentCrashPoint) {
        await this.crash()
        return
      }

      state.multiplier = current
      await this.processAutoCashouts(current)
      this.broadcast()
      return
    }

    if (state.phase === 'crashed' && now >= state.phaseEndsAt) {
      await this.nextRound()
    }
  }

  private currentCrashPoint = 1
  private runningSince = 0

  private async processAutoCashouts(multiplier: number) {
    for (const player of this.players.values()) {
      if (player.cashedOutAt !== null) continue
      if (player.autoCashout !== null && multiplier >= player.autoCashout) {
        await this.settle(player.userId, player.autoCashout).catch(() => {
          // A failed auto-cashout must not stall the round for everyone else.
        })
      }
    }
  }

  private async crash() {
    const state = this.state
    if (!state) return

    const round = await prisma.crashRound.update({
      where: { id: state.roundId },
      data: { status: 'crashed', crashedAt: new Date() },
    })

    // Everyone still in loses their stake; the wager was already debited on entry.
    // Scoped to classic — trenball bets are never "still in", they settle below.
    const open = await prisma.crashBet.findMany({
      where: { roundId: state.roundId, settled: false, mode: 'classic' },
    })
    for (const bet of open) {
      await prisma.$transaction(async (tx) => {
        await tx.crashBet.update({ where: { id: bet.id }, data: { settled: true, payout: 0n } })
        await tx.bet.create({
          data: {
            userId: bet.userId,
            game: 'crash',
            currency: bet.currency,
            wager: bet.wager,
            payout: 0n,
            multiplier: 0,
            profit: -bet.wager,
            won: false,
            nonce: round.roundIndex,
            state: JSON.stringify({ crashPoint: round.crashPoint, roundIndex: round.roundIndex }),
          },
        })
      })
    }

    await this.settleTrenball(round)

    state.phase = 'crashed'
    state.crashPoint = round.crashPoint
    state.multiplier = round.crashPoint
    state.serverSeed = round.serverSeed
    state.phaseEndsAt = Date.now() + CRASH_SETTLE_MS

    this.history = [
      { roundIndex: round.roundIndex, crashPoint: round.crashPoint, hash: round.hash },
      ...this.history,
    ].slice(0, HISTORY_LIMIT)
    state.history = this.history
    this.broadcast()
  }

  /**
   * Settle every trenball bet on the round from the final crash point. Every
   * winning pick is paid, and picks overlap, so one round can pay a player twice
   * (crash + red on a bust, green + moon on a 12x).
   *
   * Winners are credited at the FULL-precision multiplier — red is 1.960396…,
   * not 1.96, and crash is 49.995, not 49.99. Settling at the rounded display
   * value would quietly widen the edge to 1.02%.
   */
  private async settleTrenball(round: { id: string; roundIndex: number; crashPoint: number }) {
    const open = await prisma.crashBet.findMany({
      where: { roundId: round.id, settled: false, mode: 'trenball' },
    })

    for (const bet of open) {
      // A row whose pick this build no longer understands (legacy data, a rolled
      // back deploy) can't be priced. Skipping it would leave it unsettled until
      // the next restart, so refund the stake and close it out here instead.
      if (!isTrenballPick(bet.pick)) {
        await prisma
          .$transaction(async (tx) => {
            const claimed = await tx.crashBet.updateMany({
              where: { id: bet.id, settled: false },
              data: { settled: true, payout: bet.wager },
            })
            if (claimed.count === 0) return
            await credit(tx, bet.userId, bet.currency, bet.wager, 'payout', bet.id)
          })
          .catch((error) => console.error('[crash] trenball refund failed', bet.id, error))
        continue
      }
      const pick = bet.pick
      const won = trenballWins(pick, round.crashPoint)
      const multiplier = trenballMultiplier(pick)
      const payout = won ? trenballPayout(bet.wager, pick) : 0n

      try {
        await prisma.$transaction(async (tx) => {
          const claimed = await tx.crashBet.updateMany({
            where: { id: bet.id, settled: false },
            data: { settled: true, payout, cashedOutAt: won ? multiplier : null },
          })
          if (claimed.count === 0) return
          if (payout > 0n) await credit(tx, bet.userId, bet.currency, payout, 'payout', bet.id)
          await tx.bet.create({
            data: {
              userId: bet.userId,
              game: 'trenball',
              currency: bet.currency,
              wager: bet.wager,
              payout,
              multiplier: won ? multiplier : 0,
              profit: payout - bet.wager,
              won,
              nonce: round.roundIndex,
              state: JSON.stringify({
                pick,
                crashPoint: round.crashPoint,
                roundIndex: round.roundIndex,
              }),
            },
          })
        })
      } catch (error) {
        // One bad row must not strand the rest of the table's settlement.
        console.error('[crash] trenball settle failed', bet.id, error)
        continue
      }

      const entry = this.trenballBets.get(trenballKey(bet.userId, pick))
      if (entry) {
        entry.won = won
        entry.payout = fromMinor(payout, bet.currency)
      }

      if (won) {
        publish('bets', {
          id: bet.id,
          username: entry?.username ?? 'player',
          game: 'trenball',
          currency: bet.currency,
          wager: fromMinor(bet.wager, bet.currency),
          multiplier,
          payout: fromMinor(payout, bet.currency),
          profit: fromMinor(payout - bet.wager, bet.currency),
          won: true,
          at: Date.now(),
        })
      }
    }
  }

  /**
   * Back a pick for this round: crash (instant bust), red (<2x), green (>=2x) or
   * moon (>=10x). Independent of the classic bet and of each other — a player can
   * hold all of them at once, one per pick, which is why the CrashBet uniqueness
   * key carries mode and pick. The overlaps are real bets, not a mistake: a bust
   * pays crash and red, a 12x round pays green and moon.
   */
  async placeTrenballBet(params: {
    userId: string
    username: string
    currency: string
    wager: bigint
    pick: TrenballPick
    roundId?: string
  }) {
    await this.ensureRunning()
    const state = this.state
    if (!state) throw new CrashError('Round not ready')
    if (params.roundId && params.roundId !== state.roundId) throw new CrashError('The requested round has ended')
    if (state.phase !== 'betting' || Date.now() >= state.phaseEndsAt) throw new CrashError('Betting is closed for this round')
    if (!isTrenballPick(params.pick)) throw new CrashError(`Pick must be one of ${TRENBALL_PICKS.join(', ')}`)
    if (!isCurrency(params.currency)) throw new CrashError(`Unsupported currency: ${params.currency}`)
    if (params.wager <= 0n) throw new CrashError('Wager must be positive')

    const key = trenballKey(params.userId, params.pick)
    if (this.trenballBets.has(key)) throw new CrashError(`You already backed ${params.pick} this round`)

    this.pendingPlacements += 1
    try {
    let bet
    try {
      bet = await prisma.$transaction(async (tx) => {
        await debit(tx, params.userId, params.currency, params.wager, 'wager')
        await trackWager(tx, params.userId, params.currency, params.wager)
        return tx.crashBet.create({
          data: {
            roundId: state.roundId,
            userId: params.userId,
            currency: params.currency,
            wager: params.wager,
            mode: 'trenball',
            pick: params.pick,
          },
        })
      })
    } catch (error) {
      // The (roundId, userId, mode, pick) index is the real guard against a
      // double-click racing past the in-memory check.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new CrashError(`You already backed ${params.pick} this round`)
      }
      throw error
    }

    this.trenballBets.set(key, {
      username: params.username,
      currency: params.currency,
      wager: fromMinor(params.wager, params.currency),
      usdMinor: toUsdMinor(params.wager, params.currency),
      pick: params.pick,
      payout: '0',
      won: false,
    })
    this.broadcast()

    return {
      betId: bet.id,
      pick: params.pick,
      multiplier: trenballMultiplier(params.pick),
      potentialPayout: fromMinor(trenballPayout(params.wager, params.pick), params.currency),
    }
    } finally { this.pendingPlacements -= 1 }
  }

  /** Place a bet during the betting phase. */
  async placeBet(params: {
    userId: string
    username: string
    currency: string
    wager: bigint
    autoCashout: number | null
  }) {
    await this.ensureRunning()
    const state = this.state
    if (!state) throw new CrashError('Round not ready')
    if (state.phase !== 'betting' || Date.now() >= state.phaseEndsAt) throw new CrashError('Betting is closed for this round')
    if (this.players.has(params.userId)) throw new CrashError('You already have a bet this round')
    if (params.wager <= 0n) throw new CrashError('Wager must be positive')
    if (params.autoCashout !== null && params.autoCashout < 1.01) {
      throw new CrashError('Auto cashout must be at least 1.01x')
    }

    this.pendingPlacements += 1
    try {
    const bet = await prisma.$transaction(async (tx) => {
      await debit(tx, params.userId, params.currency, params.wager, 'wager')
      await trackWager(tx, params.userId, params.currency, params.wager)
      return tx.crashBet.create({
        data: {
          roundId: state.roundId,
          userId: params.userId,
          currency: params.currency,
          wager: params.wager,
          autoCashout: params.autoCashout,
        },
      })
    })

    this.players.set(params.userId, {
      betId: bet.id,
      userId: params.userId,
      username: params.username,
      currency: params.currency,
      wager: fromMinor(params.wager, params.currency),
      autoCashout: params.autoCashout,
      cashedOutAt: null,
      payout: '0',
    })
    this.broadcast()
    return bet.id
    } finally { this.pendingPlacements -= 1 }
  }

  async cashout(userId: string) {
    const state = this.state
    if (!state) throw new CrashError('Round not ready')
    if (state.phase !== 'running') throw new CrashError('Nothing to cash out')
    return this.settle(userId, state.multiplier)
  }

  private async settle(userId: string, multiplier: number) {
    const state = this.state
    if (!state) throw new CrashError('Round not ready')
    const player = this.players.get(userId)
    if (!player) throw new CrashError('You have no bet this round')
    if (player.cashedOutAt !== null) throw new CrashError('Already cashed out')

    // Claim the cashout in memory first so a double-click can't settle twice.
    player.cashedOutAt = multiplier

    const wagerMinor = await prisma.crashBet
      .findUniqueOrThrow({ where: { id: player.betId }, select: { wager: true } })
      .then((b) => b.wager)
    const payout = (wagerMinor * BigInt(Math.round(multiplier * 100))) / 100n

    await prisma.$transaction(async (tx) => {
      const claimed = await tx.crashBet.updateMany({
        where: { id: player.betId, settled: false },
        data: { settled: true, cashedOutAt: multiplier, payout },
      })
      if (claimed.count === 0) throw new CrashError('Already settled')

      await credit(tx, userId, player.currency, payout, 'payout', player.betId)
      await tx.bet.create({
        data: {
          userId,
          game: 'crash',
          currency: player.currency,
          wager: wagerMinor,
          payout,
          multiplier,
          profit: payout - wagerMinor,
          won: true,
          nonce: state.roundIndex,
          state: JSON.stringify({ cashedOutAt: multiplier, roundIndex: state.roundIndex }),
        },
      })
    })

    player.payout = fromMinor(payout, player.currency)
    this.broadcast()

    publish('bets', {
      id: player.betId,
      username: player.username,
      game: 'crash',
      currency: player.currency,
      wager: player.wager,
      multiplier,
      payout: player.payout,
      profit: fromMinor(payout - wagerMinor, player.currency),
      won: true,
      at: Date.now(),
    })

    // Currency comes back so the caller can price the toast and refresh the right
    // balance without having to guess which coin the round was staked in.
    return { multiplier, payout: player.payout, currency: player.currency }
  }

  private broadcast() {
    const snapshot = this.getState()
    if (snapshot) publish('crash', snapshot)
  }
}

export class CrashError extends Error {
  status = 400
}

// One engine per process — pinned to globalThis so it survives HMR in dev and any
// per-route module duplication in production.
const globalForCrash = globalThis as unknown as { crashEngine?: CrashEngine }
export const crashEngine = (globalForCrash.crashEngine ??= new CrashEngine())
