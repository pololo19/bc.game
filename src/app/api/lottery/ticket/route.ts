import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { LOTTERY_PICK_COUNT, LOTTERY_POOL_SIZE, buyTicket } from '@/lib/lottery-engine'
import { getBalance } from '@/lib/wallet'
import { fromMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

const schema = z.object({
  currency: z.string(),
  numbers: z
    .array(z.number().int().min(1).max(LOTTERY_POOL_SIZE))
    .length(LOTTERY_PICK_COUNT, `Pick exactly ${LOTTERY_PICK_COUNT} numbers`),
})

/** Buy one ticket for the draw currently on sale. */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = schema.parse(await req.json())

    const { ticket, draw } = await buyTicket({
      userId: user.id,
      currency: body.currency,
      numbers: body.numbers,
    })

    const balance = await getBalance(user.id, body.currency)
    return json({ ticket, draw, balance: fromMinor(balance, body.currency) })
  } catch (error) {
    return fail(error)
  }
}
