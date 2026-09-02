import { requireUser } from '@/lib/auth'
import { crashEngine } from '@/lib/crash-engine'
import { getBalance } from '@/lib/wallet'
import { fromMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

export async function POST() {
  try {
    const user = await requireUser()
    const result = await crashEngine.cashout(user.id)
    // Returned with the result so the header updates on the same round-trip, the
    // way the bet route already does.
    const balance = await getBalance(user.id, result.currency)
    return json({ ...result, balance: fromMinor(balance, result.currency) })
  } catch (error) {
    return fail(error)
  }
}
