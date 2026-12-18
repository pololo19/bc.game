import { prisma } from '@/lib/db'
import { fromMinor } from '@/lib/currencies'
import { requireAdmin } from '@/lib/auth'
import { json, fail } from '@/lib/api'
import { groupAccessLocations } from '@/lib/visitor-locations'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    await requireAdmin()
    const [
      userCount,
      betCount,
      depositCount,
      withdrawalCount,
      visitorCount,
      recentUsers,
      recentTransactions,
      recentBets,
      recentVisitors,
    ] = await Promise.all([
      prisma.user.count({ where: { NOT: { email: { endsWith: '@bot.local' } } } }),
      prisma.bet.count(),
      prisma.transaction.count({ where: { type: 'deposit' } }),
      prisma.transaction.count({ where: { type: 'withdrawal' } }),
      prisma.visitorLog.count().catch(() => 0),
      prisma.user.findMany({
        where: { NOT: { email: { endsWith: '@bot.local' } } },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: { id: true, username: true, email: true, wagered: true, createdAt: true },
      }),
      prisma.transaction.findMany({
        where: { type: { in: ['deposit', 'withdrawal'] } },
        orderBy: { createdAt: 'desc' },
        take: 40,
        include: { user: { select: { username: true } } },
      }),
      prisma.bet.findMany({
        orderBy: { createdAt: 'desc' },
        take: 40,
        include: { user: { select: { username: true } } },
      }),
      prisma.visitorLog
        .findMany({
          orderBy: { createdAt: 'desc' },
          take: 200,
        })
        .catch(() => []),
    ])

    return json({
      stats: {
        users: userCount,
        bets: betCount,
        deposits: depositCount,
        withdrawals: withdrawalCount,
        visitors: visitorCount,
      },
      users: recentUsers.map((u) => ({
        id: u.id,
        username: u.username,
        email: u.email,
        wagered: fromMinor(u.wagered, 'USDT'),
        createdAt: u.createdAt,
      })),
      transactions: recentTransactions.map((t) => ({
        id: t.id,
        username: t.user.username,
        type: t.type,
        currency: t.currency,
        amount: fromMinor(t.amount < 0n ? -t.amount : t.amount, t.currency),
        createdAt: t.createdAt,
      })),
      bets: recentBets.map((b) => ({
        id: b.id,
        username: b.user.username,
        game: b.game,
        currency: b.currency,
        wager: fromMinor(b.wager, b.currency),
        payout: fromMinor(b.payout, b.currency),
        multiplier: b.multiplier,
        won: b.won,
        createdAt: b.createdAt,
      })),
      visitors: recentVisitors,
      locations: groupAccessLocations(recentVisitors),
    })
  } catch (error) {
    return fail(error)
  }
}
