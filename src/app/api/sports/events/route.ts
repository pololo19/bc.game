import { prisma } from '@/lib/db'
import { ensureFixtures, settleDueEvents } from '@/lib/sports-engine'
import { HOUSE_EDGE } from '@/lib/constants'
import { json, fail } from '@/lib/api'

const MAX_EVENTS = 60
const MAX_RESULTS = 12

/**
 * The board, grouped by league.
 *
 * No cron exists in this build, so settlement is lazy: every request first pays
 * out anything past its kick-off, then tops the fixture list back up.
 *
 * `serverSeed` is selected only for events that have already settled — for a
 * fixture still open for betting the client gets `hash` and nothing else, which
 * is the whole point of the commitment.
 */
export async function GET(req: Request) {
  try {
    await settleDueEvents()
    await ensureFixtures()

    const url = new URL(req.url)
    const sport = url.searchParams.get('sport') ?? undefined
    const league = url.searchParams.get('league') ?? undefined

    const events = await prisma.sportEvent.findMany({
      where: {
        status: 'scheduled',
        startsAt: { gt: new Date() },
        ...(sport ? { sport } : {}),
        ...(league ? { league } : {}),
      },
      orderBy: { startsAt: 'asc' },
      take: MAX_EVENTS,
      select: {
        id: true,
        sport: true,
        league: true,
        homeTeam: true,
        awayTeam: true,
        startsAt: true,
        status: true,
        hash: true,
        markets: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            kind: true,
            name: true,
            status: true,
            selections: {
              orderBy: { createdAt: 'asc' },
              select: { id: true, label: true, odds: true, probability: true, result: true },
            },
          },
        },
      },
    })

    const byLeague = new Map<string, { league: string; sport: string; events: typeof events }>()
    for (const event of events) {
      const group = byLeague.get(event.league)
      if (group) group.events.push(event)
      else byLeague.set(event.league, { league: event.league, sport: event.sport, events: [event] })
    }

    const results = await prisma.sportEvent.findMany({
      where: { status: 'settled', ...(sport ? { sport } : {}), ...(league ? { league } : {}) },
      orderBy: { settledAt: 'desc' },
      take: MAX_RESULTS,
      select: {
        id: true,
        sport: true,
        league: true,
        homeTeam: true,
        awayTeam: true,
        startsAt: true,
        settledAt: true,
        homeScore: true,
        awayScore: true,
        hash: true,
        serverSeed: true,
      },
    })

    return json({
      leagues: [...byLeague.values()],
      results,
      houseEdge: HOUSE_EDGE,
      // Said plainly rather than buried: nothing here comes off a wire.
      note: 'Fixtures, prices and results are simulated. Each event commits sha256(serverSeed) before betting opens and reveals the seed on settlement, so any result can be recomputed and checked.',
    })
  } catch (error) {
    return fail(error)
  }
}
