import 'server-only'
import { prisma } from './db'
import { credit, debit, trackWager } from './wallet'
import { publish } from './events'
import { minesFromFloats, minesMultiplier, minesPayoutTable, validateMines, MINES_TILES } from './games/mines'
import { fromMinor, isCurrency } from './currencies'
import { HOUSE_EDGE } from './constants'
import { floats } from './provably-fair'
import { tierFor } from './vip'

export class MinesError extends Error {
  status = 400
}

export interface MinesView {
  id: string
  currency: string
  wager: string
  mineCount: number
  revealed: number[]
  status: 'active' | 'busted' | 'cashed'
  multiplier: number
  nextMultiplier: number | null
  payout: string
  /** Only populated once the round is over. */
  mines: number[] | null
}

function view(game: {
  id: string
  currency: string
  wager: bigint
  mineCount: number
  revealed: string
  minePositions: string
  status: string
  payout: bigint
}): MinesView {
  const revealed: number[] = JSON.parse(game.revealed)
  const over = game.status !== 'active'
  const table = minesPayoutTable(game.mineCount)
  return {
    id: game.id,
    currency: game.currency,
    wager: fromMinor(game.wager, game.currency),
    mineCount: game.mineCount,
    revealed,
    status: game.status as MinesView['status'],
    multiplier: minesMultiplier(game.mineCount, revealed.length),
    nextMultiplier: table[revealed.length] ?? null,
    payout: fromMinor(game.payout, game.currency),
    // Never leak mine positions while the round is live.
    mines: over ? (JSON.parse(game.minePositions) as number[]) : null,
  }
}

export async function activeGame(userId: string): Promise<MinesView | null> {
  const game = await prisma.minesGame.findFirst({ where: { userId, status: 'active' } })
  return game ? view(game) : null
}

export async function startMines(params: {
  userId: string
  currency: string
  wager: bigint
  mineCount: number
}): Promise<MinesView> {
  const { userId, currency, wager, mineCount } = params
  if (!isCurrency(currency)) throw new MinesError(`Unsupported currency: ${currency}`)
  const invalid = validateMines(mineCount)
  if (invalid) throw new MinesError(invalid)
  if (wager <= 0n) throw new MinesError('Wager must be positive')

  const existing = await prisma.minesGame.findFirst({ where: { userId, status: 'active' } })
  if (existing) throw new MinesError('You already have a Mines round in progress')

  const game = await prisma.$transaction(
    async (tx) => {
      const seed = await tx.seed.findFirst({ where: { userId, active: true } })
      if (!seed) throw new MinesError('No active seed pair')

      const claimed = await tx.seed.update({
        where: { id: seed.id },
        data: { nonce: { increment: 1 } },
        select: { nonce: true, serverSeed: true, clientSeed: true },
      })

      // The board is fixed here, before a single tile is picked.
      const draws = floats(claimed.serverSeed, claimed.clientSeed, claimed.nonce, mineCount)
      const mines = minesFromFloats(draws, mineCount)

      await debit(tx, userId, currency, wager, 'wager')
      await trackWager(tx, userId, currency, wager)

      return tx.minesGame.create({
        data: {
          userId,
          currency,
          wager,
          mineCount,
          minePositions: JSON.stringify(mines),
          revealed: '[]',
          seedId: seed.id,
          nonce: claimed.nonce,
        },
      })
    },
    { timeout: 20_000, maxWait: 10_000 },
  )

  return view(game)
}

export async function revealTile(userId: string, tile: number): Promise<MinesView> {
  if (!Number.isInteger(tile) || tile < 0 || tile >= MINES_TILES) {
    throw new MinesError('Invalid tile')
  }

  return prisma.$transaction(
    async (tx) => {
    const game = await tx.minesGame.findFirst({ where: { userId, status: 'active' } })
    if (!game) throw new MinesError('No Mines round in progress')

    const revealed: number[] = JSON.parse(game.revealed)
    if (revealed.includes(tile)) throw new MinesError('Tile already revealed')

    const mines: number[] = JSON.parse(game.minePositions)
    const hitMine = mines.includes(tile)

    if (hitMine) {
      const busted = await tx.minesGame.update({
        where: { id: game.id },
        data: { status: 'busted', endedAt: new Date(), revealed: JSON.stringify([...revealed, tile]) },
      })
      await tx.bet.create({
        data: {
          userId,
          game: 'mines',
          currency: game.currency,
          wager: game.wager,
          payout: 0n,
          multiplier: 0,
          profit: -game.wager,
          won: false,
          seedId: game.seedId,
          nonce: game.nonce,
          state: JSON.stringify({ mineCount: game.mineCount, revealed, mines, bustedOn: tile }),
        },
      })
      return view(busted)
    }

    const next = [...revealed, tile]
    const safeTiles = MINES_TILES - game.mineCount

    // Clearing every safe tile is an automatic cashout — there is nothing left to pick.
    if (next.length === safeTiles) {
      const multiplier = minesMultiplier(game.mineCount, next.length)
      const payout = (game.wager * BigInt(Math.round(multiplier * 100))) / 100n
      await credit(tx, userId, game.currency, payout, 'payout', game.id)
      const done = await tx.minesGame.update({
        where: { id: game.id },
        data: { status: 'cashed', endedAt: new Date(), revealed: JSON.stringify(next), payout },
      })
      await tx.bet.create({
        data: {
          userId,
          game: 'mines',
          currency: game.currency,
          wager: game.wager,
          payout,
          multiplier,
          profit: payout - game.wager,
          won: true,
          seedId: game.seedId,
          nonce: game.nonce,
          state: JSON.stringify({ mineCount: game.mineCount, revealed: next, mines, cleared: true }),
        },
      })
      return view(done)
    }

    const updated = await tx.minesGame.update({
      where: { id: game.id },
      data: { revealed: JSON.stringify(next) },
    })
    return view(updated)
  },
  { timeout: 20_000, maxWait: 10_000 },
  )
}

export async function cashoutMines(userId: string, username: string): Promise<MinesView> {
  const result = await prisma.$transaction(
    async (tx) => {
    const game = await tx.minesGame.findFirst({ where: { userId, status: 'active' } })
    if (!game) throw new MinesError('No Mines round in progress')

    const revealed: number[] = JSON.parse(game.revealed)
    if (revealed.length === 0) throw new MinesError('Reveal at least one tile before cashing out')

    const multiplier = minesMultiplier(game.mineCount, revealed.length)
    const payout = (game.wager * BigInt(Math.round(multiplier * 100))) / 100n
    await credit(tx, userId, game.currency, payout, 'payout', game.id)

    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { wagered: true } })
    const tier = tierFor(user.wagered)
    if (tier.rakeback > 0) {
      const rakeback = (game.wager * BigInt(Math.round(HOUSE_EDGE * tier.rakeback * 1e6))) / 1_000_000n
      if (rakeback > 0n) await credit(tx, userId, game.currency, rakeback, 'rakeback', game.id)
    }

    const done = await tx.minesGame.update({
      where: { id: game.id },
      data: { status: 'cashed', endedAt: new Date(), payout },
    })

    await tx.bet.create({
      data: {
        userId,
        game: 'mines',
        currency: game.currency,
        wager: game.wager,
        payout,
        multiplier,
        profit: payout - game.wager,
        won: true,
        seedId: game.seedId,
        nonce: game.nonce,
        state: JSON.stringify({
          mineCount: game.mineCount,
          revealed,
          mines: JSON.parse(game.minePositions),
        }),
      },
    })

    return { game: done, multiplier, payout }
  },
  { timeout: 20_000, maxWait: 10_000 },
  )

  publish('bets', {
    id: result.game.id,
    username,
    game: 'mines',
    currency: result.game.currency,
    wager: fromMinor(result.game.wager, result.game.currency),
    multiplier: result.multiplier,
    payout: fromMinor(result.payout, result.game.currency),
    profit: fromMinor(result.payout - result.game.wager, result.game.currency),
    won: true,
    at: Date.now(),
  })

  return view(result.game)
}
