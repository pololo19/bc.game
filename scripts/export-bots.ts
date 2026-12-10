/** One-shot export of bot ids for live-bots (no Prisma while traffic runs). */
import { mkdirSync, writeFileSync } from 'fs'
import { dirname, resolve } from 'path'
import { PrismaClient } from '@prisma/client'

const BOT_CACHE = resolve(process.cwd(), '.data/bots.json')

async function main() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL required')
  const sep = url.includes('?') ? '&' : '?'
  const prisma = new PrismaClient({
    datasources: { db: { url: `${url}${sep}connection_limit=1&pool_timeout=30` } },
  })
  try {
    const bots = await prisma.user.findMany({
      where: { email: { endsWith: '@bot.local' } },
      select: { id: true, username: true },
      orderBy: { createdAt: 'asc' },
    })
    mkdirSync(dirname(BOT_CACHE), { recursive: true })
    writeFileSync(BOT_CACHE, JSON.stringify(bots))
    console.log(`Exported ${bots.length} bots → ${BOT_CACHE}`)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
