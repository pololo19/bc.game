import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { settleDueEvents } from '@/lib/sports-engine'
import { fromMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

const DEFAULT_LIMIT = 25
const MAX_LIMIT = 100

/** The signed-in user's slips, newest first, cursor paginated. */
export async function GET(req: Request) {
  try {
    const user = await requireUser()
    await settleDueEvents()

    const url = new URL(req.url)
    const status = url.searchParams.get('status') ?? undefined
    const requested = Number(url.searchParams.get('limit') ?? DEFAULT_LIMIT)
    const take = Math.min(MAX_LIMIT, Number.isFinite(requested) && requested > 0 ? Math.floor(requested) : DEFAULT_LIMIT)
    const cursor = url.searchParams.get('cursor') ?? undefined

    const bets = await prisma.sportBet.findMany({
      where: { userId: user.id, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        currency: true,
        stake: true,
        potentialPayout: true,
        payout: true,
        combinedOdds: true,
        status: true,
        settledAt: true,
        createdAt: true,
        legs: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            oddsAtPlacement: true,
            selection: {
              select: {
                id: true,
                label: true,
                odds: true,
                result: true,
                market: {
                  select: {
                    id: true,
                    kind: true,
                    name: true,
                    event: {
                      select: {
                        id: true,
                        sport: true,
                        league: true,
                        homeTeam: true,
                        awayTeam: true,
                        startsAt: true,
                        status: true,
                        homeScore: true,
                        awayScore: true,
                        hash: true,
                        serverSeed: true,
                        settledAt: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    })

    const hasMore = bets.length > take
    const page = hasMore ? bets.slice(0, take) : bets

    return json({
      bets: page.map((bet) => ({
        id: bet.id,
        currency: bet.currency,
        stake: fromMinor(bet.stake, bet.currency),
        potentialPayout: fromMinor(bet.potentialPayout, bet.currency),
        payout: fromMinor(bet.payout, bet.currency),
        profit: bet.status === 'open' ? null : fromMinor(bet.payout - bet.stake, bet.currency),
        combinedOdds: bet.combinedOdds,
        status: bet.status,
        legCount: bet.legs.length,
        type: bet.legs.length > 1 ? 'accumulator' : 'single',
        settledAt: bet.settledAt,
        createdAt: bet.createdAt,
        legs: bet.legs.map((leg) => {
          const event = leg.selection.market.event
          const settled = event.status === 'settled'
          return {
            id: leg.id,
            selectionId: leg.selection.id,
            label: leg.selection.label,
            // What the bet was struck at, alongside where the price is now.
            oddsAtPlacement: leg.oddsAtPlacement,
            currentOdds: leg.selection.odds,
            result: leg.selection.result,
            market: leg.selection.market.name,
            marketKind: leg.selection.market.kind,
            event: {
              id: event.id,
              sport: event.sport,
              league: event.league,
              homeTeam: event.homeTeam,
              awayTeam: event.awayTeam,
              startsAt: event.startsAt,
              status: event.status,
              homeScore: event.homeScore,
              awayScore: event.awayScore,
              hash: event.hash,
              // Only ever revealed once the fixture is settled.
              serverSeed: settled ? event.serverSeed : null,
              settledAt: event.settledAt,
            },
          }
        }),
      })),
      nextCursor: hasMore ? page[page.length - 1].id : null,
    })
  } catch (error) {
    return fail(error)
  }
}
