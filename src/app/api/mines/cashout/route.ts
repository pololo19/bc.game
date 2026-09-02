import { requireUser } from '@/lib/auth'
import { cashoutMines } from '@/lib/mines-service'
import { getBalance } from '@/lib/wallet'
import { fromMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

export async function POST() {
  try {
    const user = await requireUser()
    const game = await cashoutMines(user.id, user.username)
    const balance = await getBalance(user.id, game.currency)
    return json({ game, balance: fromMinor(balance, game.currency) })
  } catch (error) {
    return fail(error)
  }
}
