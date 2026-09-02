import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { generateClientSeed, generateServerSeed, hashServerSeed } from '@/lib/provably-fair'
import { json, fail } from '@/lib/api'

export async function GET() {
  try {
    const user = await requireUser()
    const [active, previous] = await Promise.all([
      prisma.seed.findFirst({ where: { userId: user.id, active: true } }),
      prisma.seed.findMany({
        where: { userId: user.id, active: false },
        orderBy: { revealedAt: 'desc' },
        take: 10,
      }),
    ])

    return json({
      // The active server seed is never sent — only its commitment hash.
      active: active && {
        serverSeedHash: active.serverSeedHash,
        clientSeed: active.clientSeed,
        nonce: active.nonce,
        createdAt: active.createdAt,
      },
      previous: previous.map((s) => ({
        serverSeed: s.serverSeed,
        serverSeedHash: s.serverSeedHash,
        clientSeed: s.clientSeed,
        nonce: s.nonce,
        revealedAt: s.revealedAt,
      })),
    })
  } catch (error) {
    return fail(error)
  }
}

const schema = z.object({
  clientSeed: z
    .string()
    .min(1, 'Client seed cannot be empty')
    .max(64, 'Client seed must be at most 64 characters')
    .optional(),
})

/**
 * Rotate the seed pair: reveal the old server seed (so every bet made under it
 * becomes verifiable) and commit to a fresh one.
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const { clientSeed } = schema.parse(await req.json().catch(() => ({})))

    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.seed.findFirst({ where: { userId: user.id, active: true } })
      if (current) {
        await tx.seed.update({
          where: { id: current.id },
          data: { active: false, revealedAt: new Date() },
        })
      }

      const serverSeed = generateServerSeed()
      const next = await tx.seed.create({
        data: {
          userId: user.id,
          serverSeed,
          serverSeedHash: hashServerSeed(serverSeed),
          clientSeed: clientSeed || generateClientSeed(),
          active: true,
        },
      })

      return { revealed: current, next }
    })

    return json({
      revealed: result.revealed && {
        serverSeed: result.revealed.serverSeed,
        serverSeedHash: result.revealed.serverSeedHash,
        clientSeed: result.revealed.clientSeed,
        nonce: result.revealed.nonce,
      },
      active: {
        serverSeedHash: result.next.serverSeedHash,
        clientSeed: result.next.clientSeed,
        nonce: result.next.nonce,
      },
    })
  } catch (error) {
    return fail(error)
  }
}
