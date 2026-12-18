import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { credit } from '@/lib/wallet'
import { DEFAULT_CURRENCY, UNIT, fromMinor } from '@/lib/currencies'
import { isXmas, XMAS_CODE, XMAS_GIFT_USDT } from '@/lib/xmas'
import { json, fail } from '@/lib/api'

const schema = z.object({
  code: z.string().trim().min(1).max(32),
})

export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const { code } = schema.parse(await req.json())
    const normalized = code.trim().toUpperCase()

    if (normalized !== XMAS_CODE) {
      return json({ error: 'Promo code not found or already redeemed.' }, { status: 404 })
    }
    if (!isXmas()) {
      return json({ error: 'The Christmas code has expired.' }, { status: 400 })
    }

    const refId = `promo:${XMAS_CODE}:${user.id}`
    const already = await prisma.transaction.findFirst({
      where: { userId: user.id, refId },
      select: { id: true },
    })
    if (already) {
      return json({ error: 'You already claimed the Christmas gift.' }, { status: 409 })
    }

    const amount = BigInt(XMAS_GIFT_USDT) * UNIT
    const balance = await prisma.$transaction((tx) =>
      credit(tx, user.id, DEFAULT_CURRENCY, amount, 'bonus', refId),
    )

    return json({
      code: XMAS_CODE,
      amount: fromMinor(amount, DEFAULT_CURRENCY),
      currency: DEFAULT_CURRENCY,
      balance: fromMinor(balance, DEFAULT_CURRENCY),
      message: `$${XMAS_GIFT_USDT} Christmas gift credited`,
    })
  } catch (error) {
    return fail(error)
  }
}
