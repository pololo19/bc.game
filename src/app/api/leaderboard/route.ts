import { prisma } from '@/lib/db'
import { fromMinor } from '@/lib/currencies'
import { tierFor } from '@/lib/vip'
import { json, fail } from '@/lib/api'

export const revalidate = 15

const PRIZE_POOLS: Record<string, number> = {
  day: 50_000,
  week: 300_000,
}

// Payout shares for top 10 ranks (sums to 100%)
const RANK_SHARES = [
  0.3, 0.2, 0.14, 0.1, 0.07,
  0.06, 0.05, 0.035, 0.025, 0.02,
]

function bonusForRank(range: string, rank: number): number {
  const pool = PRIZE_POOLS[range] ?? 0
  const share = RANK_SHARES[rank - 1] ?? 0
  return Math.round(pool * share)
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url)
    const range = url.searchParams.get('range') ?? 'all'
    const prizePool = PRIZE_POOLS[range] ?? 0

    if (range === 'all') {
      const users = await prisma.user.findMany({
        orderBy: { wagered: 'desc' },
        take: 10,
        select: { id: true, username: true, avatar: true, wagered: true },
      })
      return json({
        range,
        prizePool,
        rows: users.map((u, i) => ({
          rank: i + 1,
          username: u.username,
          avatar: u.avatar,
          value: fromMinor(u.wagered, 'USDT'),
          tier: tierFor(u.wagered),
          bonus: 0,
        })),
      })
    }

    // Windowed boards aggregate turnover from the bet table instead of the
    // lifetime counter on the user row.
    const since = new Date(Date.now() - (range === 'day' ? 864e5 : 6048e5))
    const grouped = await prisma.bet.groupBy({
      by: ['userId'],
      where: { createdAt: { gte: since } },
      _sum: { wager: true },
      orderBy: { _sum: { wager: 'desc' } },
      take: 10,
    })
    const users = await prisma.user.findMany({
      where: { id: { in: grouped.map((g) => g.userId) } },
      select: { id: true, username: true, avatar: true, wagered: true },
    })
    const byId = new Map(users.map((u) => [u.id, u]))

    return json({
      range,
      prizePool,
      rows: grouped.map((g, i) => {
        const user = byId.get(g.userId)
        const rank = i + 1
        return {
          rank,
          username: user?.username ?? 'unknown',
          avatar: user?.avatar ?? null,
          value: fromMinor(g._sum.wager ?? 0n, 'USDT'),
          tier: tierFor(user?.wagered ?? 0n),
          bonus: bonusForRank(range, rank),
        }
      }),
    })
  } catch (error) {
    return fail(error)
  }
}
