import { randomBytes } from 'crypto'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { requireAdmin } from '@/lib/auth'
import { json, fail } from '@/lib/api'
import { DEFAULT_CURRENCY, UNIT, fromMinor } from '@/lib/currencies'
import { generatePromoCode } from '@/lib/bonus-code'

export const dynamic = 'force-dynamic'

const createSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, 'Code must be at least 3 characters')
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, 'Use letters, numbers, _ or - only')
    .optional(),
  amount: z.coerce.number().positive('Amount must be greater than 0').max(1_000_000),
  maxUses: z.coerce.number().int().positive().max(1_000_000).optional(),
  endsAt: z.string().min(1).optional(),
  note: z.string().trim().max(120).optional(),
  active: z.boolean().optional(),
})

type BonusRow = {
  id: string
  code: string
  amount: bigint
  currency: string
  maxUses: number | null
  usedCount: number
  startsAt: Date | null
  endsAt: Date | null
  active: boolean
  note: string | null
  createdAt: Date
}

function toBigInt(value: unknown): bigint {
  if (typeof value === 'bigint') return value
  if (typeof value === 'number') return BigInt(Math.trunc(value))
  if (typeof value === 'string') return BigInt(value)
  return 0n
}

function serialize(row: BonusRow) {
  const amount = toBigInt(row.amount)
  return {
    id: row.id,
    code: row.code,
    amount: fromMinor(amount, row.currency || DEFAULT_CURRENCY),
    currency: row.currency,
    maxUses: row.maxUses,
    usedCount: row.usedCount,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    active: row.active,
    note: row.note,
    createdAt: row.createdAt,
  }
}

function adminError(error: unknown) {
  const full = error instanceof Error ? error.message : String(error ?? '')
  if (/unique constraint|already exists|P2002/i.test(full)) {
    return json({ error: 'That code already exists. Share the live row in the table — that string is the promo code.' }, { status: 409 })
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2021') {
      return json({ error: 'BonusCode table is missing. Run prisma db push, then restart the server.' }, { status: 500 })
    }
    const line = error.message.split('\n').filter((part) => part && !part.startsWith('Invalid `'))[0]
    return json({ error: line ?? 'Database error' }, { status: 500 })
  }
  if (error instanceof Prisma.PrismaClientValidationError) {
    return json({ error: error.message.split('\n').filter(Boolean)[0] ?? 'Invalid bonus code data' }, { status: 400 })
  }
  const err = error as { status?: number; message?: string }
  if (err?.status && err.status < 500) {
    return json({ error: err.message ?? 'Request failed' }, { status: err.status })
  }
  if (error instanceof z.ZodError) return fail(error)
  const message = error instanceof Error ? error.message.split('\n').filter(Boolean)[0] : null
  console.error('[bonus-codes]', error)
  return json({ error: message || 'Something went wrong' }, { status: 500 })
}

async function listCodes(): Promise<BonusRow[]> {
  try {
    return await prisma.bonusCode.findMany({ orderBy: { createdAt: 'desc' } })
  } catch {
    const rows = await prisma.$queryRaw<BonusRow[]>`
      SELECT * FROM "BonusCode" ORDER BY "createdAt" DESC
    `
    return rows
  }
}

function bonusDelegate() {
  return (prisma as unknown as { bonusCode?: { create: (args: unknown) => Promise<BonusRow> } }).bonusCode
}

async function insertCode(data: {
  code: string
  amount: bigint
  currency: string
  maxUses: number | null
  endsAt: Date | null
  note: string | null
  active: boolean
}): Promise<BonusRow> {
  const already = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "BonusCode" WHERE code = ${data.code} LIMIT 1
  `
  if (already[0]) {
    throw Object.assign(new Error('That code already exists.'), { status: 409 })
  }

  const delegate = bonusDelegate()
  try {
    if (delegate?.create) {
      return await delegate.create({ data })
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw error
    }
    console.error('[bonus-codes] prisma.bonusCode.create failed, using SQL insert', error)
  }
    const id = `c${Date.now().toString(36)}${randomBytes(6).toString('hex')}`
    try {
      await prisma.$executeRaw`
        INSERT INTO "BonusCode" (id, code, amount, currency, "maxUses", "usedCount", "endsAt", active, note, "createdAt")
        VALUES (
          ${id},
          ${data.code},
          ${data.amount},
          ${data.currency},
          ${data.maxUses},
          0,
          ${data.endsAt},
          ${data.active},
          ${data.note},
          NOW()
        )
      `
    } catch (rawError) {
      const message = rawError instanceof Error ? rawError.message : String(rawError)
      if (/unique|duplicate/i.test(message)) {
        throw Object.assign(new Error('That code already exists.'), { status: 409 })
      }
      throw rawError
    }
    const rows = await prisma.$queryRaw<BonusRow[]>`
      SELECT * FROM "BonusCode" WHERE code = ${data.code} LIMIT 1
    `
    if (!rows[0]) throw new Error('Code was inserted but could not be read back.')
    return rows[0]
}

export async function GET() {
  try {
    await requireAdmin()
    const rows = await listCodes()
    return json({ codes: rows.map(serialize) })
  } catch (error) {
    return adminError(error)
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin()
    const body = createSchema.parse(await req.json())
    const code = (body.code?.trim() ? body.code : generatePromoCode()).toUpperCase()

    let endsAt: Date | null = null
    if (body.endsAt) {
      const parsed = new Date(body.endsAt)
      if (!Number.isFinite(parsed.getTime())) {
        return json({ error: 'Expiry date is invalid.' }, { status: 400 })
      }
      endsAt = parsed
    }

    const row = await insertCode({
      code,
      amount: BigInt(Math.round(body.amount)) * UNIT,
      currency: DEFAULT_CURRENCY,
      maxUses: body.maxUses ?? null,
      endsAt,
      note: body.note ?? null,
      active: body.active ?? true,
    })
    return json({ code: serialize(row) })
  } catch (error) {
    return adminError(error)
  }
}
