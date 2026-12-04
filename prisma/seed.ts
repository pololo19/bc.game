/**
 * Seeds a playable database: demo accounts with balances and seed pairs, a
 * pre-committed crash hash chain, and enough historical bets that the lobby,
 * leaderboard and live feed have something to show on first load.
 *
 * Uses relative imports and inlines the few server-only helpers it needs, so it
 * runs under plain `tsx` outside the Next runtime.
 */
import { PrismaClient } from '@prisma/client'
import { createHash, randomBytes, scrypt as scryptCb } from 'crypto'
import { promisify } from 'util'
import {
  HOUSE_EDGE,
  float,
  floats,
  generateServerSeed,
  hashServerSeed,
  shuffleIndices,
} from '../src/lib/provably-fair'
import { diceFromFloats } from '../src/lib/games/dice'
import { limboFromFloats } from '../src/lib/games/limbo'
import { plinkoFromFloats } from '../src/lib/games/plinko'
import { wheelFromFloats } from '../src/lib/games/wheel'
import { CURRENCIES, UNIT, getCurrency } from '../src/lib/currencies'

const prisma = new PrismaClient()
const scrypt = promisify(scryptCb) as (p: string, s: Buffer, k: number) => Promise<Buffer>

const CHAIN_LENGTH = 2000

async function hashPassword(password: string) {
  const salt = randomBytes(16)
  const derived = await scrypt(password, salt, 64)
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`
}

const sha256 = (input: string) => createHash('sha256').update(input).digest('hex')

const DEMO_USERS = [
  { username: 'nakamoto', email: 'nakamoto@example.com', bankroll: 25_000 },
  { username: 'degen_dave', email: 'dave@example.com', bankroll: 8_400 },
  { username: 'moonshot', email: 'moon@example.com', bankroll: 15_200 },
  { username: 'tiltmaster', email: 'tilt@example.com', bankroll: 3_100 },
  { username: 'coldwallet', email: 'cold@example.com', bankroll: 42_000 },
  { username: 'player', email: 'player@example.com', bankroll: 5_000 },
]

const PASSWORD = 'password123'

async function main() {
  console.log('Seeding…')

  const passwordHash = await hashPassword(PASSWORD)

  for (const demo of DEMO_USERS) {
    const existing = await prisma.user.findUnique({ where: { username: demo.username } })
    if (existing) continue

    const serverSeed = randomBytes(32).toString('hex')
    await prisma.user.create({
      data: {
        username: demo.username,
        email: demo.email,
        passwordHash,
        balances: {
          create: CURRENCIES.map((c) => ({
            currency: c.code,
            amount: c.code === 'USDT' ? BigInt(demo.bankroll) * UNIT : 0n,
          })),
        },
        seeds: {
          create: {
            serverSeed,
            serverSeedHash: sha256(serverSeed),
            clientSeed: randomBytes(10).toString('hex'),
            active: true,
          },
        },
      },
    })
  }
  console.log(`  users: ${DEMO_USERS.length}`)

  // Crash hash chain — generated once, played in reverse order of generation so
  // each round's seed hashes to the previous round's seed.
  const existingRounds = await prisma.crashRound.count()
  if (existingRounds === 0) {
    const terminal = randomBytes(32).toString('hex')
    const chain: string[] = [terminal]
    for (let i = 1; i < CHAIN_LENGTH; i++) chain.push(sha256(chain[i - 1]))
    chain.reverse()

    await prisma.crashRound.createMany({
      data: chain.map((serverSeed, i) => {
        const hash = sha256(serverSeed)
        const h = parseInt(hash.slice(0, 13), 16)
        const f = h / 2 ** 52
        const crashPoint = Math.max(1, Math.floor((0.99 / (1 - f)) * 100) / 100)
        return { roundIndex: i, serverSeed, hash, crashPoint }
      }),
    })
    console.log(`  crash rounds: ${CHAIN_LENGTH}`)
  }

  // Historical bets so the feed and leaderboard aren't empty on a cold start.
  const betCount = await prisma.bet.count()
  if (betCount === 0) {
    const users = await prisma.user.findMany({ include: { seeds: { where: { active: true } } } })
    const games = ['dice', 'limbo', 'plinko', 'wheel'] as const
    let created = 0

    for (const user of users) {
      const seed = user.seeds[0]
      if (!seed) continue

      for (let n = 1; n <= 40; n++) {
        const game = games[Math.floor(Math.random() * games.length)]
        const wagerUnits = [0.5, 1, 2, 5, 10, 25][Math.floor(Math.random() * 6)]
        const wager = BigInt(Math.round(wagerUnits * Number(UNIT)))

        let multiplier = 0
        let won = false
        let state: Record<string, unknown> = {}

        if (game === 'dice') {
          const o = diceFromFloats(floats(seed.serverSeed, seed.clientSeed, n, 1), {
            target: 50,
            direction: 'over',
          })
          multiplier = o.won ? o.multiplier : 0
          won = o.won
          state = { ...o, target: 50, direction: 'over' }
        } else if (game === 'limbo') {
          const o = limboFromFloats(floats(seed.serverSeed, seed.clientSeed, n, 1), {
            targetMultiplier: 2,
          })
          multiplier = o.won ? 2 : 0
          won = o.won
          state = { ...o, targetMultiplier: 2 }
        } else if (game === 'plinko') {
          const o = plinkoFromFloats(floats(seed.serverSeed, seed.clientSeed, n, 16), {
            rows: 16,
            risk: 'medium',
          })
          multiplier = o.multiplier
          won = o.multiplier >= 1
          state = { ...o, rows: 16, risk: 'medium' }
        } else {
          const o = wheelFromFloats(floats(seed.serverSeed, seed.clientSeed, n, 1), {
            segments: 20,
            risk: 'medium',
          })
          multiplier = o.multiplier
          won = o.multiplier >= 1
          state = { ...o, segments: 20, risk: 'medium' }
        }

        const payout = (wager * BigInt(Math.round(multiplier * 100))) / 100n
        await prisma.bet.create({
          data: {
            userId: user.id,
            game,
            currency: 'USDT',
            wager,
            payout,
            multiplier,
            profit: payout - wager,
            won,
            seedId: seed.id,
            nonce: n,
            state: JSON.stringify(state),
            createdAt: new Date(Date.now() - Math.random() * 6 * 864e5),
          },
        })
        created++
      }

      const totalWagered = await prisma.bet.aggregate({
        where: { userId: user.id },
        _sum: { wager: true },
      })
      await prisma.user.update({
        where: { id: user.id },
        data: { wagered: totalWagered._sum.wager ?? 0n },
      })
      await prisma.seed.update({ where: { id: seed.id }, data: { nonce: 40 } })
    }
    console.log(`  bets: ${created}`)
  }

  // A little chat so the panel isn't blank.
  if ((await prisma.chatMessage.count()) === 0) {
    const users = await prisma.user.findMany({ take: 4 })
    const lines = [
      'gm degens',
      'just hit 340x on limbo, retiring',
      'mines with 24 bombs is a personality test',
      'verify your seeds people, it takes 10 seconds',
    ]
    for (let i = 0; i < lines.length; i++) {
      await prisma.chatMessage.create({
        data: { userId: users[i % users.length].id, body: lines[i], room: 'en' },
      })
    }
  }

  await seedLottery()
  await seedPredictionRounds()

  console.log(`\nDone. Demo login — username: player   password: ${PASSWORD}`)
}

// ---------------------------------------------------------------------------
// LOTTERY / PREDICTION
//
// Markets below are simulated server-side with commit-reveal seeds so outcomes
// are verifiable after settlement.
// ---------------------------------------------------------------------------

// --- Lottery ---------------------------------------------------------------

const LOTTERY_POOL = 49
const LOTTERY_PICKS = 6
const LOTTERY_TICKET_PRICE = 5n * UNIT // 5 USDT a line
const LOTTERY_CURRENCY = 'USDT'

/**
 * The draw rule. Six distinct balls from 1–49, taken straight from the standard
 * shuffle over the committed seed with the draw index as the client seed — so a
 * player can rerun it themselves once the seed is revealed. The lottery engine
 * MUST derive winning numbers exactly this way or these historical draws will
 * not verify against their published hashes.
 */
function lotteryNumbers(serverSeed: string, drawIndex: number): number[] {
  return shuffleIndices(serverSeed, String(drawIndex), 0, LOTTERY_POOL, LOTTERY_PICKS)
    .map((index) => index + 1)
    .sort((a, b) => a - b)
}

async function seedLottery() {
  if ((await prisma.lotteryDraw.count()) > 0) {
    console.log('  lottery draws: already seeded, skipped')
    return
  }

  const now = Date.now()
  const history = [45, 30, 15] // minutes ago; a draw every quarter hour
  let drawIndex = 1

  for (const minutesAgo of history) {
    const serverSeed = generateServerSeed()
    const drawnAt = new Date(now - minutesAgo * 60_000)
    await prisma.lotteryDraw.create({
      data: {
        drawIndex,
        serverSeed, // revealed: this draw is settled and checkable
        hash: hashServerSeed(serverSeed),
        drawsAt: drawnAt,
        status: 'drawn',
        winningNumbers: JSON.stringify(lotteryNumbers(serverSeed, drawIndex)),
        ticketPrice: LOTTERY_TICKET_PRICE,
        currency: LOTTERY_CURRENCY,
        drawnAt,
      },
    })
    drawIndex++
  }

  // The live draw. Seed stays server-side and winningNumbers stays "[]" until
  // it is drawn; only the hash is public while tickets are on sale.
  const openSeed = generateServerSeed()
  await prisma.lotteryDraw.create({
    data: {
      drawIndex,
      serverSeed: openSeed,
      hash: hashServerSeed(openSeed),
      drawsAt: new Date(now + 10 * 60_000),
      status: 'open',
      ticketPrice: LOTTERY_TICKET_PRICE,
      currency: LOTTERY_CURRENCY,
    },
  })

  console.log(
    `  lottery draws: ${drawIndex} (1 open in 10m, ${history.length} drawn, ${LOTTERY_PICKS}/${LOTTERY_POOL})`,
  )
}

// --- Crypto price prediction ------------------------------------------------

const PREDICTION_ASSETS = ['ETH', 'BNB', 'TRX']

async function seedPredictionRounds() {
  if ((await prisma.predictionRound.count()) > 0) {
    console.log('  prediction rounds: already seeded, skipped')
    return
  }

  const now = Date.now()
  for (const asset of PREDICTION_ASSETS) {
    const serverSeed = generateServerSeed()
    // There is no price API. The open is the app's own indicative USD rate,
    // nudged up to ±0.4% by the committed seed itself, and the walk from there
    // to the close is generated from the same seed at settlement.
    const base = getCurrency(asset).usdRate
    const drift = (float(serverSeed, asset, 0) - 0.5) * 0.008
    const openPrice = Math.round(base * (1 + drift) * 100) / 100

    await prisma.predictionRound.create({
      data: {
        asset,
        roundIndex: 0,
        serverSeed,
        hash: hashServerSeed(serverSeed),
        status: 'betting',
        openPrice,
        lockAt: new Date(now + 2 * 60_000),
        settleAt: new Date(now + 5 * 60_000),
        // pricePath stays "[]" until settlement — publishing it early would give
        // the round away.
      },
    })
  }

  console.log(`  prediction rounds: ${PREDICTION_ASSETS.length} open (${PREDICTION_ASSETS.join(', ')})`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
