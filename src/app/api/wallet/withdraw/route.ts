import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { debit, InsufficientFunds } from '@/lib/wallet'
import { UNIT, fromMinor, isCurrency, toMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

const schema = z.object({
  currency: z.string(),
  amount: z.union([z.string(), z.number()]),
  address: z.string().trim().min(6).max(128).optional(),
})

/**
 * Demo withdrawal — debits the play-money balance. In production this would
 * enqueue an on-chain send; here the ledger entry is the whole story.
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = schema.parse(await req.json())
    if (!isCurrency(body.currency)) return json({ error: 'Unsupported currency' }, { status: 400 })

    let minor: bigint
    try {
      minor = toMinor(body.amount)
    } catch {
      return json({ error: 'Invalid amount' }, { status: 400 })
    }
    if (minor <= 0n) return json({ error: 'Enter a withdrawal amount greater than zero' }, { status: 400 })
    if (minor > 1_000_000n * UNIT) return json({ error: 'Amount too large' }, { status: 400 })

    try {
      const balance = await prisma.$transaction((tx) =>
        debit(tx, user.id, body.currency, minor, 'withdrawal', body.address ?? undefined),
      )
      return json({
        currency: body.currency,
        withdrawn: fromMinor(minor, body.currency),
        balance: fromMinor(balance, body.currency),
        address: body.address ?? null,
      })
    } catch (error) {
      if (error instanceof InsufficientFunds) {
        return json({ error: error.message }, { status: 400 })
      }
      throw error
    }
  } catch (error) {
    return fail(error)
  }
}
