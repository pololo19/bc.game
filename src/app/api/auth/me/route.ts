import { currentUser } from '@/lib/auth'
import { getBalances } from '@/lib/wallet'
import { tierFor, nextTier, tierProgress } from '@/lib/vip'
import { fromMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

export async function GET() {
  try {
    const user = await currentUser()
    if (!user) return json({ user: null })

    const balances = await getBalances(user.id)
    return json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
        createdAt: user.createdAt,
        wagered: fromMinor(user.wagered, 'USDT'),
        vip: {
          tier: tierFor(user.wagered),
          next: nextTier(user.wagered),
          progress: tierProgress(user.wagered),
        },
      },
      balances: Object.fromEntries(
        Object.entries(balances).map(([code, amount]) => [code, fromMinor(amount, code)]),
      ),
    })
  } catch (error) {
    return fail(error)
  }
}
