/**
 * Seeds 4k+ simulated player profiles for a production-like lobby.
 *
 * Idempotent: skips emails that already exist (@bot.local).
 *
 *   npm run bots:seed
 *   BOT_COUNT=5000 npm run bots:seed
 */
import { createHash, randomBytes, scrypt as scryptCb } from 'crypto'
import { mkdirSync, writeFileSync } from 'fs'
import { dirname, resolve } from 'path'
import { promisify } from 'util'
import { PrismaClient } from '@prisma/client'
import { CURRENCIES, UNIT, stakeFromUsd, toMinor } from '../src/lib/currencies'
import {
  BOT_COUNT_DEFAULT,
  BOT_PASSWORD,
  botAvatar,
  botEmail,
  botUsername,
  randomBankrollUsdt,
  randomWageredMinor,
} from './lib/bot-persona'

const BOT_CACHE = resolve(process.cwd(), '.data/bots.json')

const prisma = new PrismaClient()
const scrypt = promisify(scryptCb) as (p: string, s: Buffer, k: number) => Promise<Buffer>
const sha256 = (input: string) => createHash('sha256').update(input).digest('hex')

const BATCH = 200

async function hashPassword(password: string) {
  const salt = randomBytes(16)
  const derived = await scrypt(password, salt, 64)
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`
}

async function main() {
  const target = Math.max(
    1,
    Number.parseInt(process.env.BOT_COUNT ?? String(BOT_COUNT_DEFAULT), 10) || BOT_COUNT_DEFAULT,
  )

  console.log(`Seeding up to ${target} bot profiles…`)

  const existing = await prisma.user.count({
    where: { email: { endsWith: '@bot.local' } },
  })
  if (existing >= target) {
    console.log(`Already have ${existing} bots (≥ ${target}). Nothing to do.`)
    return
  }

  const passwordHash = await hashPassword(BOT_PASSWORD)
  const startIndex = existing
  const toCreate = target - existing
  console.log(`Creating ${toCreate} bots (index ${startIndex} → ${target - 1})…`)

  let created = 0
  for (let offset = 0; offset < toCreate; offset += BATCH) {
    const slice = Math.min(BATCH, toCreate - offset)
    const users = Array.from({ length: slice }, (_, i) => {
      const index = startIndex + offset + i
      return {
        username: botUsername(index),
        email: botEmail(index),
        passwordHash,
        avatar: botAvatar(index),
        role: 'user',
        wagered: randomWageredMinor(),
      }
    })

    await prisma.user.createMany({ data: users, skipDuplicates: true })

    const emails = users.map((u) => u.email)
    // Only attach ledger rows for accounts that were actually inserted this run.
    const rows = await prisma.user.findMany({
      where: { email: { in: emails }, balances: { none: {} } },
      select: { id: true },
    })

    if (rows.length > 0) {
      const balances = rows.flatMap((row) => {
        const bankroll = BigInt(randomBankrollUsdt()) * UNIT
        const usd = Number(bankroll / UNIT)
        return CURRENCIES.map((c) => ({
          userId: row.id,
          currency: c.code,
          amount: toMinor(stakeFromUsd(usd, c.code)),
        }))
      })

      const seeds = rows.map((row) => {
        const serverSeed = randomBytes(32).toString('hex')
        return {
          userId: row.id,
          serverSeed,
          serverSeedHash: sha256(serverSeed),
          clientSeed: randomBytes(10).toString('hex'),
          active: true,
          nonce: 0,
        }
      })

      await prisma.balance.createMany({ data: balances })
      await prisma.seed.createMany({ data: seeds })
    }

    created += slice
    console.log(`  … ${Math.min(existing + created, target)}/${target}`)
  }

  // A splash of historical chat so the panel isn't empty before live-bots start.
  const chatCount = await prisma.chatMessage.count()
  if (chatCount < 30) {
    const sample = await prisma.user.findMany({
      where: { email: { endsWith: '@bot.local' } },
      take: 40,
      orderBy: { wagered: 'desc' },
      select: { id: true },
    })
    const lines = [
      'lobby looking full tonight',
      'who is grinding limbo?',
      'crash about to print',
      'gl hf',
      'nice volume',
      'vip grind continues',
      'just verified last seed',
      'small wins add up',
    ]
    for (let i = 0; i < Math.min(20, sample.length); i++) {
      await prisma.chatMessage.create({
        data: {
          userId: sample[i].id,
          room: 'en',
          body: lines[i % lines.length],
          createdAt: new Date(Date.now() - (20 - i) * 45_000),
        },
      })
    }
    console.log('  seeded starter chat messages')
  }

  const allBots = await prisma.user.findMany({
    where: { email: { endsWith: '@bot.local' } },
    select: { id: true, username: true },
    orderBy: { createdAt: 'asc' },
  })
  mkdirSync(dirname(BOT_CACHE), { recursive: true })
  writeFileSync(BOT_CACHE, JSON.stringify(allBots))
  console.log(`\nDone. Bot profiles: ${allBots.length}`)
  console.log(`Actor cache: ${BOT_CACHE}`)
  console.log(`Shared password: ${BOT_PASSWORD}`)
  console.log('Start live traffic with: npm run bots:live')
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
