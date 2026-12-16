import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { startCoinflip } from '@/lib/coinflip-service'
import { getBalance } from '@/lib/wallet'
import { fromMinor, toMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

const schema = z.object({
  currency: z.string(),
  wager: z.string(),
})

export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = schema.parse(await req.json())
    const game = await startCoinflip({
      userId: user.id,
      currency: body.currency,
      wager: toMinor(body.wager),
    })
    const balance = await getBalance(user.id, body.currency)
    return json({ game, balance: fromMinor(balance, body.currency) })
  } catch (error) {
    return fail(error)
  }
}
