import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { credit } from '@/lib/wallet'
import { UNIT, fromMinor, getCurrency, isCurrency, toMinor } from '@/lib/currencies'
import { isDepositCurrency, type WalletFamily } from '@/lib/deposit-chains'
import { json, fail } from '@/lib/api'

const schema = z.object({
  family: z.enum(['evm', 'tron']),
  currency: z.string(),
  amount: z.string(),
  address: z.string().min(6).max(128),
  txHash: z.string().min(6).max(128),
  mode: z.enum(['native', 'signed']),
})

const MAX_DEPOSIT_USD = 5_000

/**
 * Credits a wallet deposit after the client submits a transfer / signed proof.
 * Production should confirm the tx on-chain before calling `credit`; this demo
 * credits once the wallet returns a tx hash (or signed receipt id).
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = schema.parse(await req.json())
    const family = body.family as WalletFamily

    if (!isCurrency(body.currency) || !isDepositCurrency(family, body.currency)) {
      return json({ error: 'Unsupported deposit asset for this network' }, { status: 400 })
    }

    let amount: bigint
    try {
      amount = toMinor(body.amount)
    } catch {
      return json({ error: 'Invalid amount' }, { status: 400 })
    }
    if (amount <= 0n) return json({ error: 'Amount must be positive' }, { status: 400 })

    const config = getCurrency(body.currency)
    const usd = Number(amount) / Number(UNIT) * config.usdRate
    if (usd > MAX_DEPOSIT_USD) {
      return json({ error: `Max deposit is about $${MAX_DEPOSIT_USD}` }, { status: 400 })
    }

    const refId = `dep:${family}:${body.txHash.toLowerCase()}`
    const existing = await prisma.transaction.findFirst({
      where: { refId },
      select: { id: true },
    })
    if (existing) return json({ error: 'This deposit was already credited' }, { status: 409 })

    const balance = await prisma.$transaction((tx) =>
      credit(tx, user.id, body.currency, amount, 'deposit', refId),
    )

    return json({
      currency: body.currency,
      credited: fromMinor(amount, body.currency),
      balance: fromMinor(balance, body.currency),
      txHash: body.txHash,
      address: body.address,
      mode: body.mode,
      family,
    })
  } catch (error) {
    return fail(error)
  }
}
