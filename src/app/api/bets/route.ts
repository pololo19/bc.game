import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { fromMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

export async function GET(req: Request) {
  try {
    const user = await requireUser()
    const url = new URL(req.url)
    const game = url.searchParams.get('game') ?? undefined
    const take = Math.min(100, Number(url.searchParams.get('limit') ?? 50))
    const cursor = url.searchParams.get('cursor') ?? undefined

    const bets = await prisma.bet.findMany({
      where: { userId: user.id, ...(game ? { game } : {}) },
      orderBy: { createdAt: 'desc' },
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: { seed: { select: { serverSeedHash: true, serverSeed: true, active: true } } },
    })

    const hasMore = bets.length > take
    const page = hasMore ? bets.slice(0, take) : bets

    return json({
      bets: page.map((b) => ({
        id: b.id,
        game: b.game,
        currency: b.currency,
        wager: fromMinor(b.wager, b.currency),
        payout: fromMinor(b.payout, b.currency),
        profit: fromMinor(b.profit, b.currency),
        multiplier: b.multiplier,
        won: b.won,
        nonce: b.nonce,
        state: JSON.parse(b.state),
        createdAt: b.createdAt,
        clientSeedHash: b.seed?.serverSeedHash,
        // Only revealed once the seed pair has been rotated.
        serverSeed: b.seed && !b.seed.active ? b.seed.serverSeed : null,
      })),
      nextCursor: hasMore ? page[page.length - 1].id : null,
    })
  } catch (error) {
    return fail(error)
  }
}
