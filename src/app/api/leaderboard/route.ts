import { prisma } from '@/lib/db'
import { fromMinor } from '@/lib/currencies'
import { tierFor } from '@/lib/vip'
import { json, fail } from '@/lib/api'

export const revalidate = 15

export async function GET(req: Request) {
  try {
    const url = new URL(req.url)
    const range = url.searchParams.get('range') ?? 'all'

    if (range === 'all') {
      const users = await prisma.user.findMany({
        orderBy: { wagered: 'desc' },
        take: 25,
        select: { id: true, username: true, avatar: true, wagered: true },
      })
      return json({
        range,
        rows: users.map((u, i) => ({
          rank: i + 1,
          username: u.username,
          avatar: u.avatar,
          value: fromMinor(u.wagered, 'USDT'),
          tier: tierFor(u.wagered),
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
      take: 25,
    })
    const users = await prisma.user.findMany({
      where: { id: { in: grouped.map((g) => g.userId) } },
      select: { id: true, username: true, avatar: true, wagered: true },
    })
    const byId = new Map(users.map((u) => [u.id, u]))

    return json({
      range,
      rows: grouped.map((g, i) => {
        const user = byId.get(g.userId)
        return {
          rank: i + 1,
          username: user?.username ?? 'unknown',
          avatar: user?.avatar ?? null,
          value: fromMinor(g._sum.wager ?? 0n, 'USDT'),
          tier: tierFor(user?.wagered ?? 0n),
        }
      }),
    })
  } catch (error) {
    return fail(error)
  }
}
