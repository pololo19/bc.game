import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { placeBet, type InstantInput } from '@/lib/bet-engine'
import { toMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

const schema = z.discriminatedUnion('game', [
  z.object({
    game: z.literal('dice'),
    currency: z.string(),
    wager: z.string(),
    target: z.number(),
    direction: z.enum(['over', 'under']),
  }),
  z.object({
    game: z.literal('limbo'),
    currency: z.string(),
    wager: z.string(),
    targetMultiplier: z.number(),
  }),
  z.object({
    game: z.literal('plinko'),
    currency: z.string(),
    wager: z.string(),
    rows: z.union([z.literal(8), z.literal(12), z.literal(16)]),
    risk: z.enum(['low', 'medium', 'high']),
  }),
  z.object({
    game: z.literal('wheel'),
    currency: z.string(),
    wager: z.string(),
    segments: z.union([z.literal(10), z.literal(20), z.literal(30), z.literal(40), z.literal(50)]),
    risk: z.enum(['low', 'medium', 'high']),
  }),
])

/** Single entry point for the instant-settle games. */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = schema.parse(await req.json())

    let spec: InstantInput
    switch (body.game) {
      case 'dice':
        spec = { game: 'dice', input: { target: body.target, direction: body.direction } }
        break
      case 'limbo':
        spec = { game: 'limbo', input: { targetMultiplier: body.targetMultiplier } }
        break
      case 'plinko':
        spec = { game: 'plinko', input: { rows: body.rows, risk: body.risk } }
        break
      case 'wheel':
        spec = { game: 'wheel', input: { segments: body.segments, risk: body.risk } }
        break
    }

    const result = await placeBet({
      userId: user.id,
      username: user.username,
      currency: body.currency,
      wager: toMinor(body.wager),
      spec,
    })
    return json(result)
  } catch (error) {
    return fail(error)
  }
}
