import { prisma } from '@/lib/db'
import { json, fail } from '@/lib/api'

export const dynamic = 'force-dynamic'

/** 100 pages × 12 rounds per page in the History panel. */
const MAX_HISTORY = 1200

export async function GET() {
  try {
    const rows = await prisma.crashRound.findMany({
      where: { status: 'crashed' },
      orderBy: { roundIndex: 'desc' },
      take: MAX_HISTORY,
      select: { roundIndex: true, crashPoint: true, hash: true },
    })
    return json({ rounds: rows })
  } catch (error) {
    return fail(error)
  }
}
