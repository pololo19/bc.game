import { currentUser } from '@/lib/auth'
import {
  LOTTERY_DRAW_INTERVAL_MS,
  LOTTERY_PICK_COUNT,
  LOTTERY_POOL_SIZE,
  currentDraw,
  drawIfDue,
  lotteryRtp,
  lotteryTiers,
  recentDraws,
  userTickets,
  type LotteryTicketView,
} from '@/lib/lottery-engine'
import { json, fail } from '@/lib/api'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * Lottery state: the draw on sale, recent results, and the prize table.
 *
 * There is no cron here, so this is also what drives the clock — any draw whose
 * time has passed is made (and the next one opened) before the response is
 * built. `drawIfDue()` collapses concurrent callers, so a busy page costs one
 * pass, not one per reader.
 */
export async function GET() {
  try {
    await drawIfDue()

    const user = await currentUser()
    const draw = await currentDraw()
    const results = await recentDraws()
    const tickets: LotteryTicketView[] = user ? await userTickets(user.id) : []

    return json({
      draw,
      results,
      tickets,
      paytable: lotteryTiers(),
      rtp: lotteryRtp(),
      poolSize: LOTTERY_POOL_SIZE,
      pickCount: LOTTERY_PICK_COUNT,
      intervalMs: LOTTERY_DRAW_INTERVAL_MS,
      // Lets the client run a countdown off the server's clock instead of its own.
      serverTime: Date.now(),
    })
  } catch (error) {
    return fail(error)
  }
}
