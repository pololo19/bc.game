import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { requireAdmin } from '@/lib/auth'
import { json, fail } from '@/lib/api'
import { fromMinor } from '@/lib/currencies'

export const dynamic = 'force-dynamic'

const patchSchema = z.object({
  active: z.boolean().optional(),
})

function toBigInt(value: unknown): bigint {
  if (typeof value === 'bigint') return value
  if (typeof value === 'number') return BigInt(Math.trunc(value))
  if (typeof value === 'string') return BigInt(value)
  return 0n
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin()
    const { id } = await params
    const body = patchSchema.parse(await req.json())
    let row: {
      id: string
      code: string
      amount: bigint | string | number
      currency: string
      maxUses: number | null
      usedCount: number
      startsAt: Date | null
      endsAt: Date | null
      active: boolean
      note: string | null
      createdAt: Date
    } | null = null
    try {
      row = await prisma.bonusCode.update({
        where: { id },
        data: body,
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        return json({ error: 'Code not found' }, { status: 404 })
      }
      if (typeof body.active === 'boolean') {
        await prisma.$executeRaw`UPDATE "BonusCode" SET active = ${body.active} WHERE id = ${id}`
        const rows = await prisma.$queryRaw<typeof row[]>`SELECT * FROM "BonusCode" WHERE id = ${id} LIMIT 1`
        row = rows[0] ?? null
      }
    }
    if (!row) return json({ error: 'Code not found' }, { status: 404 })
    return json({
      code: { ...row, amount: fromMinor(toBigInt(row.amount), row.currency) },
    })
  } catch (error) {
    return fail(error)
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin()
    const { id } = await params
    try {
      await prisma.bonusCode.delete({ where: { id } })
    } catch {
      await prisma.$executeRaw`DELETE FROM "BonusCode" WHERE id = ${id}`
    }
    return json({ ok: true })
  } catch (error) {
    return fail(error)
  }
}
