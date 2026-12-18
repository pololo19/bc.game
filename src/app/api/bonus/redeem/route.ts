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

    let promo: Awaited<ReturnType<typeof prisma.bonusCode.findUnique>> = null
    try {
      promo = await prisma.bonusCode.findUnique({ where: { code: normalized } })
    } catch {
      const rows = await prisma.$queryRaw<
        Array<{
          id: string
          code: string
          amount: bigint
          currency: string
          maxUses: number | null
          usedCount: number
          startsAt: Date | null
          endsAt: Date | null
          active: boolean
        }>
      >`SELECT * FROM "BonusCode" WHERE code = ${normalized} LIMIT 1`
      promo = rows[0] ?? null
    }
    const xmasFallback = normalized === XMAS_CODE && isXmas() && !promo

    if (!promo && !xmasFallback) {
      if (normalized === XMAS_CODE && !isXmas()) {
        return json({ error: 'The Christmas code has expired.' }, { status: 400 })
      }
      return json({ error: 'Promo code not found or already redeemed.' }, { status: 404 })
    }

    const now = new Date()
    if (promo) {
      if (!promo.active) {
        return json({ error: 'This promo code is disabled.' }, { status: 400 })
      }
      if (promo.startsAt && promo.startsAt > now) {
        return json({ error: 'This promo code is not active yet.' }, { status: 400 })
      }
      if (promo.endsAt && promo.endsAt < now) {
        return json({ error: 'This promo code has expired.' }, { status: 400 })
      }
      if (promo.maxUses != null && promo.usedCount >= promo.maxUses) {
        return json({ error: 'This promo code has no remaining uses.' }, { status: 400 })
      }
    }

    const amount = promo
      ? typeof promo.amount === 'bigint'
        ? promo.amount
        : BigInt(String(promo.amount))
      : BigInt(XMAS_GIFT_USDT) * UNIT
    const currency = promo?.currency ?? DEFAULT_CURRENCY
    const refId = `promo:${normalized}:${user.id}`

    const already = await prisma.transaction.findFirst({
      where: { userId: user.id, refId },
      select: { id: true },
    })
    if (already) {
      return json({ error: 'You already claimed this bonus code.' }, { status: 409 })
    }

    const balance = await prisma.$transaction(async (tx) => {
      if (promo) {
        let bumped = 0
        try {
          const result = await tx.bonusCode.updateMany({
            where: {
              id: promo.id,
              active: true,
              OR: [{ maxUses: null }, { usedCount: { lt: promo.maxUses ?? 0 } }],
            },
            data: { usedCount: { increment: 1 } },
          })
          bumped = result.count
        } catch {
          bumped = await tx.$executeRaw`
            UPDATE "BonusCode"
            SET "usedCount" = "usedCount" + 1
            WHERE id = ${promo.id}
              AND active = true
              AND ("maxUses" IS NULL OR "usedCount" < "maxUses")
          `
        }
        if (bumped === 0) {
          throw Object.assign(new Error('This promo code has no remaining uses.'), { status: 400 })
        }
      }
      return credit(tx, user.id, currency, amount, 'bonus', refId)
    })

    const credited = fromMinor(amount, currency)
    return json({
      code: normalized,
      amount: credited,
      currency,
      balance: fromMinor(balance, currency),
      message: `$${credited} ${currency} credited`,
    })
  } catch (error) {
    return fail(error)
  }
}
