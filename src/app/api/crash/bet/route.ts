import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { crashEngine } from '@/lib/crash-engine'
import { getBalance } from '@/lib/wallet'
import { fromMinor, toMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

const schema = z.object({
  currency: z.string(),
  wager: z.string(),
  autoCashout: z.number().min(1.01).nullable().optional(),
})

export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = schema.parse(await req.json())
    const betId = await crashEngine.placeBet({
      userId: user.id,
      username: user.username,
      currency: body.currency,
      wager: toMinor(body.wager),
      autoCashout: body.autoCashout ?? null,
    })
    const balance = await getBalance(user.id, body.currency)
    return json({ betId, balance: fromMinor(balance, body.currency) })
  } catch (error) {
    return fail(error)
  }
}
