import { prisma } from '@/lib/db'
import { fromMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

export const revalidate = 30

export async function GET() {
  try {
    const [betCount, userCount, volume, biggest] = await Promise.all([
      prisma.bet.count(),
      prisma.user.count(),
      prisma.bet.aggregate({ _sum: { wager: true } }),
      prisma.bet.findFirst({
        orderBy: { multiplier: 'desc' },
        include: { user: { select: { username: true } } },
      }),
    ])

    return json({
      bets: betCount,
      players: userCount,
      volume: fromMinor(volume._sum.wager ?? 0n, 'USDT'),
      biggestWin: biggest && {
        username: biggest.user.username,
        game: biggest.game,
        multiplier: biggest.multiplier,
        payout: fromMinor(biggest.payout, biggest.currency),
        currency: biggest.currency,
      },
    })
  } catch (error) {
    return fail(error)
  }
}
