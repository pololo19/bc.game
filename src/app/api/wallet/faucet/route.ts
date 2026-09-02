import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { credit } from '@/lib/wallet'
import { UNIT, fromMinor, getCurrency, isCurrency } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

const schema = z.object({ currency: z.string() })

const COOLDOWN_MS = 1000 * 60 * 5

/**
 * Demo faucet. This is what stands in for a real deposit — see README for where a
 * production build would swap in an on-chain deposit watcher instead.
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const { currency } = schema.parse(await req.json())
    if (!isCurrency(currency)) return json({ error: 'Unsupported currency' }, { status: 400 })

    const last = await prisma.transaction.findFirst({
      where: { userId: user.id, type: 'faucet' },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    })
    if (last && Date.now() - last.createdAt.getTime() < COOLDOWN_MS) {
      const wait = Math.ceil((COOLDOWN_MS - (Date.now() - last.createdAt.getTime())) / 1000)
      return json({ error: `Faucet on cooldown — try again in ${wait}s` }, { status: 429 })
    }

    const config = getCurrency(currency)
    const amount = BigInt(Math.round(config.faucet * Number(UNIT)))

    const balance = await prisma.$transaction((tx) =>
      credit(tx, user.id, currency, amount, 'faucet'),
    )

    return json({
      currency,
      credited: fromMinor(amount, currency),
      balance: fromMinor(balance, currency),
    })
  } catch (error) {
    return fail(error)
  }
}
