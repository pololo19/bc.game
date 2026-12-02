import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { predictionEngine } from '@/lib/prediction-engine'
import { getBalance } from '@/lib/wallet'
import { fromMinor, toMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

const schema = z.object({
  asset: z.string(),
  durationSec: z.union([z.literal(5), z.literal(10), z.literal(40)]).default(40),
  currency: z.string(),
  stake: z.string(),
  direction: z.enum(['up', 'down']),
})

/** Call the selected expiry. Correct pays 1.98x; a dead-flat close is refunded. */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = schema.parse(await req.json())
    const bet = await predictionEngine.placeBet({
      userId: user.id,
      username: user.username,
      asset: body.asset,
      durationSec: body.durationSec,
      currency: body.currency,
      stake: toMinor(body.stake),
      direction: body.direction,
    })
    const balance = await getBalance(user.id, body.currency)
    return json({ ...bet, currency: body.currency, balance: fromMinor(balance, body.currency) })
  } catch (error) {
    return fail(error)
  }
}
