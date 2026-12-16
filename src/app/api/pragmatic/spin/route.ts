import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { credit, debit, trackWager } from '@/lib/wallet'
import { fromMinor, isCurrency, toMinor } from '@/lib/currencies'
import { floats } from '@/lib/provably-fair'
import { publish } from '@/lib/events'
import { getPragmaticGame } from '@/lib/pragmatic'
import { runTumbleSpin } from '@/lib/games/tumble-slot'
import { json, fail } from '@/lib/api'

const schema = z.object({
  slug: z.string(),
  currency: z.string(),
  wager: z.string(),
})

export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = schema.parse(await req.json())
    const game = getPragmaticGame(body.slug)
    if (!game) return json({ error: 'Unknown game' }, { status: 404 })
    if (!isCurrency(body.currency)) return json({ error: 'Unsupported currency' }, { status: 400 })

    const wager = toMinor(body.wager)
    if (wager <= 0n) return json({ error: 'Wager must be positive' }, { status: 400 })

    const settled = await prisma.$transaction(async (tx) => {
      const seed = await tx.seed.findFirst({ where: { userId: user.id, active: true } })
      if (!seed) throw new Error('No active seed pair')

      const claimed = await tx.seed.update({
        where: { id: seed.id },
        data: { nonce: { increment: 1 } },
        select: { id: true, nonce: true, serverSeed: true, clientSeed: true },
      })

      let balance = await debit(tx, user.id, body.currency, wager, 'wager')
      await trackWager(tx, user.id, body.currency, wager)

      const stream = floats(claimed.serverSeed, claimed.clientSeed, claimed.nonce, 256)
      let cursor = 0
      const rng = () => stream[cursor++ % stream.length] ?? Math.random()

      const spin = runTumbleSpin(game.slug, rng)
      const payout = (wager * BigInt(Math.round(spin.totalMultiplier * 100))) / 100n

      if (payout > 0n) {
        balance = await credit(tx, user.id, body.currency, payout, 'payout')
      }

      const bet = await tx.bet.create({
        data: {
          userId: user.id,
          game: game.slug,
          currency: body.currency,
          wager,
          payout,
          multiplier: spin.totalMultiplier,
          profit: payout - wager,
          won: payout > 0n,
          seedId: claimed.id,
          nonce: claimed.nonce,
          state: JSON.stringify({
            cascades: spin.steps.length,
            orbMultiplier: spin.orbMultiplier,
          }),
        },
      })

      return { bet, spin, payout, balance }
    })

    publish('bets', {
      id: settled.bet.id,
      game: game.slug,
      username: user.username,
      currency: body.currency,
      wager: fromMinor(wager, body.currency),
      multiplier: settled.spin.totalMultiplier,
      payout: fromMinor(settled.payout, body.currency),
      won: settled.payout > 0n,
      createdAt: settled.bet.createdAt.toISOString(),
    })

    return json({
      spin: settled.spin,
      payout: fromMinor(settled.payout, body.currency),
      balance: fromMinor(settled.balance, body.currency),
    })
  } catch (error) {
    return fail(error)
  }
}
