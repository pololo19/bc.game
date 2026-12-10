import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as { prismaTx?: PrismaClient }

function datasourceUrl(): string | undefined {
  const url = process.env.DATABASE_URL
  if (!url) return undefined
  // Cap the pool for Aiven, but keep enough headroom for crash crowd fills + SSE.
  let next = url
  if (/[?&]connection_limit=/.test(next)) {
    next = next.replace(/([?&]connection_limit=)\d+/g, '$18')
  } else {
    next += `${next.includes('?') ? '&' : '?'}connection_limit=8`
  }
  if (/[?&]pool_timeout=/.test(next)) {
    next = next.replace(/([?&]pool_timeout=)\d+/g, '$130')
  } else {
    next += '&pool_timeout=30'
  }
  return next
}

export const prisma =
  globalForPrisma.prismaTx ??
  new PrismaClient({
    datasources: datasourceUrl() ? { db: { url: datasourceUrl() } } : undefined,
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    // Aiven remote Postgres regularly exceeds Prisma's 5s interactive-tx default
    // during bet settlement (debit + credit + bet row + wager tracking).
    transactionOptions: {
      maxWait: 10_000,
      timeout: 20_000,
    },
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prismaTx = prisma
