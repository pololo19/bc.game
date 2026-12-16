import { requireUser } from '@/lib/auth'
import { cashoutCoinflip } from '@/lib/coinflip-service'
import { getBalance } from '@/lib/wallet'
import { fromMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

export async function POST() {
  try {
    const user = await requireUser()
    const game = await cashoutCoinflip(user.id, user.username)
    const balance = await getBalance(user.id, game.currency)
    return json({ game, balance: fromMinor(balance, game.currency) })
  } catch (error) {
    return fail(error)
  }
}
