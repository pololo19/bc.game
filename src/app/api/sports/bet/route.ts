import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { MAX_LEGS, placeSportsBet, settleDueEvents } from '@/lib/sports-engine'
import { toMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

const schema = z.object({
  currency: z.string().min(1),
  stake: z.string().regex(/^\d+(\.\d+)?$/, 'Invalid stake'),
  selectionIds: z.array(z.string().min(1)).min(1, 'Add a selection to your slip').max(MAX_LEGS, `A slip holds at most ${MAX_LEGS} legs`),
})

/** Place a single or an accumulator. One leg is a single, more than one is a parlay. */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = schema.parse(await req.json())

    // Clear out anything that has kicked off first, so a stale board on the
    // client cannot get a bet in on a fixture that has already started.
    await settleDueEvents()

    const bet = await placeSportsBet({
      userId: user.id,
      username: user.username,
      currency: body.currency,
      stake: toMinor(body.stake),
      selectionIds: body.selectionIds,
    })

    return json({ bet, balance: bet.balance })
  } catch (error) {
    return fail(error)
  }
}
