import { requireUser } from '@/lib/auth'
import { getBalances } from '@/lib/wallet'
import { prisma } from '@/lib/db'
import { fromMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

export async function GET() {
  try {
    const user = await requireUser()
    const [balances, transactions] = await Promise.all([
      getBalances(user.id),
      prisma.transaction.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ])

    return json({
      balances: Object.fromEntries(
        Object.entries(balances).map(([code, amount]) => [code, fromMinor(amount, code)]),
      ),
      transactions: transactions.map((t) => ({
        id: t.id,
        type: t.type,
        currency: t.currency,
        amount: fromMinor(t.amount, t.currency),
        balanceAfter: fromMinor(t.balanceAfter, t.currency),
        createdAt: t.createdAt,
      })),
    })
  } catch (error) {
    return fail(error)
  }
}
