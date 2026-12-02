import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { formatUsd, toUsdMinor } from '@/lib/currencies'
import { GAMES } from '@/lib/games'
import { json, fail } from '@/lib/api'

const GAME_NAME = new Map<string, string>([
  ...GAMES.map((g) => [g.slug, g.name] as const),
  ['updown', 'Up Down'],
  ['predictions', 'Up Down'],
])

export async function GET() {
  try {
    const user = await requireUser()

    const [betGroups, betWins, crashGroups, crashWins, predGroups, predWins] = await Promise.all([
      prisma.bet.groupBy({
        by: ['game', 'currency'],
        where: { userId: user.id },
        _sum: { wager: true },
        _count: { _all: true },
      }),
      prisma.bet.count({ where: { userId: user.id, won: true } }),
      prisma.crashBet.groupBy({
        by: ['currency'],
        where: { userId: user.id },
        _sum: { wager: true },
        _count: { _all: true },
      }),
      prisma.crashBet.count({ where: { userId: user.id, payout: { gt: 0 } } }),
      prisma.predictionBet.groupBy({
        by: ['currency'],
        where: { userId: user.id },
        _sum: { stake: true },
        _count: { _all: true },
      }),
      prisma.predictionBet.count({ where: { userId: user.id, result: 'won' } }),
    ])

    const byGame = new Map<string, { wagerUsd: bigint; bets: number }>()

    function add(game: string, currency: string, wager: bigint | null, bets: number) {
      if (!wager || wager <= 0n || bets <= 0) return
      const row = byGame.get(game) ?? { wagerUsd: 0n, bets: 0 }
      row.wagerUsd += toUsdMinor(wager, currency)
      row.bets += bets
      byGame.set(game, row)
    }

    for (const row of betGroups) {
      add(row.game, row.currency, row._sum.wager, row._count._all)
    }
    for (const row of crashGroups) {
      add('crash', row.currency, row._sum.wager, row._count._all)
    }
    for (const row of predGroups) {
      add('updown', row.currency, row._sum.stake, row._count._all)
    }

    let totalBets = 0
    let totalWagerUsd = 0n
    for (const row of byGame.values()) {
      totalBets += row.bets
      totalWagerUsd += row.wagerUsd
    }

    // Prefer lifetime VIP tracker when present (covers all product lines).
    const tracked = user.wagered > 0n ? user.wagered : totalWagerUsd

    const topGames = [...byGame.entries()]
      .sort((a, b) => (b[1].wagerUsd > a[1].wagerUsd ? 1 : -1))
      .slice(0, 3)
      .map(([slug, row]) => ({
        slug,
        name: GAME_NAME.get(slug) ?? slug,
        wagered: formatUsd(row.wagerUsd),
        bets: row.bets,
      }))

    return json({
      totalWins: betWins + crashWins + predWins,
      totalBets,
      totalWagered: formatUsd(tracked),
      topGames,
      medals: 0,
      joinedAt: user.createdAt.toISOString(),
    })
  } catch (error) {
    return fail(error)
  }
}
