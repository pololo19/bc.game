import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { flipCoinflip } from '@/lib/coinflip-service'
import { getBalance } from '@/lib/wallet'
import { fromMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

const schema = z.object({
  side: z.enum(['heads', 'tails']),
})

export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = schema.parse(await req.json())
    const game = await flipCoinflip({
      userId: user.id,
      username: user.username,
      side: body.side,
    })
    const balance = await getBalance(user.id, game.currency)
    return json({ game, balance: fromMinor(balance, game.currency) })
  } catch (error) {
    return fail(error)
  }
}
