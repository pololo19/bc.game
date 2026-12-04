import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { crashEngine } from '@/lib/crash-engine'
import { getBalance } from '@/lib/wallet'
import { fromMinor, toMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'
import {
  TRENBALL_PICKS,
  isTrenballPick,
  trenballDisplayMultiplier,
  type TrenballPick,
} from '@/lib/games/trenball'

const schema = z.object({
  currency: z.string(),
  wager: z.string(),
  roundId: z.string().min(1).optional(),
  /**
   * Validated through the game module's own guard rather than a second literal
   * list, so a pick can never exist in the engine while the API rejects it.
   */
  pick: z.custom<TrenballPick>(isTrenballPick, {
    message: `Pick must be one of ${TRENBALL_PICKS.join(', ')}`,
  }),
})

/**
 * Trenball — back a pick on the current crash round. Crash pays 49.995x on an
 * instant bust, red 1.960396…x under 2x, green 2x from 2x, moon 10x from 10x;
 * all four settle from the round's own crash point and each is priced to 99% on
 * its own. They are separate bets from the classic game and from each other, so
 * a player may hold any combination — and the winning sets overlap on purpose (a
 * bust pays crash and red, a 12x round pays green and moon).
 *
 * Betting phase only, one bet per pick per round; both rules are enforced in the
 * engine, and the (roundId, userId, mode, pick) unique index is the real backstop.
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = schema.parse(await req.json())
    const bet = await crashEngine.placeTrenballBet({
      userId: user.id,
      username: user.username,
      currency: body.currency,
      wager: toMinor(body.wager),
      pick: body.pick,
      roundId: body.roundId,
    })
    const balance = await getBalance(user.id, body.currency)
    return json({
      ...bet,
      // Full precision is what settles; this is what the ticket should show.
      display: trenballDisplayMultiplier(body.pick),
      currency: body.currency,
      balance: fromMinor(balance, body.currency),
    })
  } catch (error) {
    return fail(error)
  }
}
