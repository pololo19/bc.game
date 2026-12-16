import 'server-only'
import { randomUUID } from 'crypto'
import { prisma } from './db'
import { credit, debit, trackWager } from './wallet'
import { publish } from './events'
import {
  COINFLIP_MAX_STREAK,
  coinflipFromFloat,
  coinflipMultiplier,
  type CoinSide,
} from './games/coinflip'
import { fromMinor, isCurrency } from './currencies'
import { floats } from './provably-fair'
import { tierFor } from './vip'

export class CoinflipError extends Error {
  status = 400
}

export interface CoinflipStep {
  pick: CoinSide
  result: CoinSide
  won: boolean
}

export interface CoinflipView {
  id: string
  currency: string
  wager: string
  streak: number
  status: 'active' | 'busted' | 'cashed'
  multiplier: number
  nextMultiplier: number | null
  payout: string
  nextPayout: string | null
  history: CoinflipStep[]
}

interface ActiveCoinflip {
  id: string
  userId: string
  currency: string
  wager: bigint
  seedId: string
  nonce: number
  outcomes: CoinSide[]
  history: CoinflipStep[]
}

const g = globalThis as unknown as { __bonenzaCoinflip?: Map<string, ActiveCoinflip> }
const activeRounds = g.__bonenzaCoinflip ?? (g.__bonenzaCoinflip = new Map<string, ActiveCoinflip>())

function calcPayout(wager: bigint, multiplier: number): bigint {
  return (wager * BigInt(Math.round(multiplier * 10_000))) / 10_000n
}

function toView(
  round: ActiveCoinflip,
  status: CoinflipView['status'],
  settledPayout?: bigint,
): CoinflipView {
  const streak = round.history.filter((h) => h.won).length
  const multiplier = status === 'busted' ? 0 : streak > 0 ? coinflipMultiplier(streak) : 1
  const nextMultiplier =
    status === 'active' && streak < COINFLIP_MAX_STREAK ? coinflipMultiplier(streak + 1) : null
  const payoutMinor =
    settledPayout ?? (status === 'busted' ? 0n : streak > 0 ? calcPayout(round.wager, multiplier) : 0n)
  const nextPayoutMinor = nextMultiplier ? calcPayout(round.wager, nextMultiplier) : null

  return {
    id: round.id,
    currency: round.currency,
    wager: fromMinor(round.wager, round.currency),
    streak,
    status,
    multiplier,
    nextMultiplier,
    payout: fromMinor(payoutMinor, round.currency),
    nextPayout: nextPayoutMinor !== null ? fromMinor(nextPayoutMinor, round.currency) : null,
    history: round.history,
  }
}

export function activeCoinflip(userId: string): CoinflipView | null {
  const round = activeRounds.get(userId)
  return round ? toView(round, 'active') : null
}

export async function startCoinflip(params: {
  userId: string
  currency: string
  wager: bigint
}): Promise<CoinflipView> {
  const { userId, currency, wager } = params
  if (!isCurrency(currency)) throw new CoinflipError(`Unsupported currency: ${currency}`)
  if (wager <= 0n) throw new CoinflipError('Wager must be positive')
  if (activeRounds.has(userId)) {
    throw new CoinflipError('You already have a Coinflip round in progress')
  }

  const created = await prisma.$transaction(async (tx) => {
    const seed = await tx.seed.findFirst({ where: { userId, active: true } })
    if (!seed) throw new CoinflipError('No active seed pair')

    const claimed = await tx.seed.update({
      where: { id: seed.id },
      data: { nonce: { increment: 1 } },
      select: { id: true, nonce: true, serverSeed: true, clientSeed: true },
    })

    await debit(tx, userId, currency, wager, 'wager')
    await trackWager(tx, userId, currency, wager)

    const draws = floats(claimed.serverSeed, claimed.clientSeed, claimed.nonce, COINFLIP_MAX_STREAK)
    const outcomes = draws.map(coinflipFromFloat)

    return { seedId: claimed.id, nonce: claimed.nonce, outcomes }
  })

  const round: ActiveCoinflip = {
    id: randomUUID(),
    userId,
    currency,
    wager,
    seedId: created.seedId,
    nonce: created.nonce,
    outcomes: created.outcomes,
    history: [],
  }
  activeRounds.set(userId, round)

  return toView(round, 'active')
}

export async function flipCoinflip(params: {
  userId: string
  username: string
  side: CoinSide
}): Promise<CoinflipView> {
  const { userId, username, side } = params
  const round = activeRounds.get(userId)
  if (!round) throw new CoinflipError('No active Coinflip round')

  const stepIndex = round.history.length
  const result = round.outcomes[stepIndex] ?? 'heads'
  const won = result === side

  round.history.push({ pick: side, result, won })

  if (!won) {
    activeRounds.delete(userId)
    const bet = await prisma.$transaction(async (tx) => {
      const createdBet = await tx.bet.create({
        data: {
          userId,
          game: 'coinflip',
          currency: round.currency,
          wager: round.wager,
          payout: 0n,
          multiplier: 0,
          profit: -round.wager,
          won: false,
          seedId: round.seedId,
          nonce: round.nonce,
          state: JSON.stringify({ history: round.history }),
        },
      })
      return createdBet
    })

    publish('bets', {
      id: bet.id,
      game: 'coinflip',
      username,
      currency: round.currency,
      wager: fromMinor(round.wager, round.currency),
      multiplier: 0,
      payout: fromMinor(0n, round.currency),
      won: false,
      createdAt: bet.createdAt.toISOString(),
    })

    return toView(round, 'busted', 0n)
  }

  // Auto-cashout if max streak is reached
  if (round.history.length >= COINFLIP_MAX_STREAK) {
    return cashoutCoinflip(userId, username)
  }

  return toView(round, 'active')
}

export async function cashoutCoinflip(userId: string, username: string): Promise<CoinflipView> {
  const round = activeRounds.get(userId)
  if (!round) throw new CoinflipError('No active Coinflip round')
  const streak = round.history.filter((h) => h.won).length
  if (streak < 1) throw new CoinflipError('Flip at least once before cashing out')

  activeRounds.delete(userId)

  const multiplier = coinflipMultiplier(streak)
  const payout = calcPayout(round.wager, multiplier)

  const settled = await prisma.$transaction(async (tx) => {
    await credit(tx, userId, round.currency, payout, 'payout', round.id)
    const bet = await tx.bet.create({
      data: {
        userId,
        game: 'coinflip',
        currency: round.currency,
        wager: round.wager,
        payout,
        multiplier,
        profit: payout - round.wager,
        won: true,
        seedId: round.seedId,
        nonce: round.nonce,
        state: JSON.stringify({ history: round.history, streak }),
      },
    })
    return bet
  })

  publish('bets', {
    id: settled.id,
    game: 'coinflip',
    username,
    currency: round.currency,
    wager: fromMinor(round.wager, round.currency),
    multiplier,
    payout: fromMinor(payout, round.currency),
    won: true,
    createdAt: settled.createdAt.toISOString(),
  })

  return toView(round, 'cashed', payout)
}
