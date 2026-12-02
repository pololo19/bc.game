import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as { prismaTx?: PrismaClient }

export const prisma =
  globalForPrisma.prismaTx ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    // Aiven remote Postgres regularly exceeds Prisma's 5s interactive-tx default
    // during bet settlement (debit + credit + bet row + wager tracking).
    transactionOptions: {
      maxWait: 10_000,
      timeout: 20_000,
    },
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prismaTx = prisma
