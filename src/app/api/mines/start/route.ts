import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { startMines } from '@/lib/mines-service'
import { getBalance } from '@/lib/wallet'
import { fromMinor, toMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

const schema = z.object({
  currency: z.string(),
  wager: z.string(),
  mineCount: z.number().int().min(1).max(24),
})

export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = schema.parse(await req.json())
    const game = await startMines({
      userId: user.id,
      currency: body.currency,
      wager: toMinor(body.wager),
      mineCount: body.mineCount,
    })
    const balance = await getBalance(user.id, body.currency)
    return json({ game, balance: fromMinor(balance, body.currency) })
  } catch (error) {
    return fail(error)
  }
}
