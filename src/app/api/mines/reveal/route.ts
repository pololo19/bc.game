import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { revealTile } from '@/lib/mines-service'
import { getBalance } from '@/lib/wallet'
import { fromMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

const schema = z.object({ tile: z.number().int().min(0).max(24) })

export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const { tile } = schema.parse(await req.json())
    const game = await revealTile(user.id, tile)
    const balance = await getBalance(user.id, game.currency)
    return json({ game, balance: fromMinor(balance, game.currency) })
  } catch (error) {
    return fail(error)
  }
}
