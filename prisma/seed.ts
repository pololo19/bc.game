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

  await seedSportsbook()
  await seedLottery()
  await seedPredictionRounds()

  console.log(`\nDone. Demo login — username: player   password: ${PASSWORD}`)
}

// ---------------------------------------------------------------------------
// SPORTSBOOK / LOTTERY / PREDICTION
//
// This project makes no network calls. There is no odds feed, no lottery
// operator and no crypto price API behind any of the data below — every market
// is SIMULATED server-side, which is exactly what makes it verifiable: each
// event, draw and round commits to sha256(serverSeed) before betting opens and
// reveals the seed on settlement, so anyone can recompute the outcome.
//
// Prices are honest rather than rigged. Each book's true probabilities sum to
// exactly 1, then every price is quoted at (1 - HOUSE_EDGE) / p, so the book
// pays out 99% of a fair book and sum(1 / odds) is exactly 1 / 0.99. The edge
// lives in the price and nowhere else — the RNG that settles these events is
// the same unskewed HMAC stream every other game uses.
// ---------------------------------------------------------------------------

type Sport = 'soccer' | 'basketball' | 'tennis'
type MarketKind = '1x2' | 'totals' | 'btts'

interface Fixture {
  sport: Sport
  league: string
  home: string
  away: string
}

/** An outcome before the margin is applied: `p` is the simulator's true chance. */
interface Outcome {
  label: string
  p: number
}

interface DraftMarket {
  kind: MarketKind
  name: string
  outcomes: Outcome[]
}

interface FootballRating {
  strength: number // Elo-style rating
  attack: number // goals scored per match against an average side
}

interface BasketballRating {
  strength: number
  offense: number // points per game
}

interface TennisRating {
  strength: number
}

const FOOTBALL_RATINGS: Record<string, FootballRating> = {
  // Premier League
  'Manchester City': { strength: 1935, attack: 2.15 },
  Arsenal: { strength: 1900, attack: 1.95 },
  Liverpool: { strength: 1890, attack: 2.05 },
  Chelsea: { strength: 1810, attack: 1.7 },
  'Tottenham Hotspur': { strength: 1795, attack: 1.8 },
  'Aston Villa': { strength: 1770, attack: 1.65 },
  'Newcastle United': { strength: 1760, attack: 1.6 },
  'Manchester United': { strength: 1755, attack: 1.5 },
  'Brighton & Hove Albion': { strength: 1720, attack: 1.45 },
  'West Ham United': { strength: 1690, attack: 1.35 },
  Brentford: { strength: 1680, attack: 1.4 },
  'Crystal Palace': { strength: 1670, attack: 1.3 },
  Fulham: { strength: 1665, attack: 1.3 },
  'Wolverhampton Wanderers': { strength: 1655, attack: 1.25 },
  Everton: { strength: 1650, attack: 1.15 },
  'Nottingham Forest': { strength: 1640, attack: 1.2 },
  // La Liga
  'Real Madrid': { strength: 1950, attack: 2.2 },
  Barcelona: { strength: 1920, attack: 2.3 },
  'Atletico Madrid': { strength: 1850, attack: 1.75 },
  'Athletic Club': { strength: 1780, attack: 1.55 },
  'Real Sociedad': { strength: 1750, attack: 1.45 },
  Villarreal: { strength: 1740, attack: 1.6 },
  Girona: { strength: 1730, attack: 1.7 },
  'Real Betis': { strength: 1720, attack: 1.45 },
  Sevilla: { strength: 1700, attack: 1.3 },
  Valencia: { strength: 1680, attack: 1.25 },
  'Celta Vigo': { strength: 1660, attack: 1.35 },
  Getafe: { strength: 1650, attack: 1.1 },
}

const BASKETBALL_RATINGS: Record<string, BasketballRating> = {
  'Boston Celtics': { strength: 1650, offense: 120.5 },
  'Denver Nuggets': { strength: 1615, offense: 116.0 },
  'Oklahoma City Thunder': { strength: 1610, offense: 119.0 },
  'Minnesota Timberwolves': { strength: 1580, offense: 113.0 },
  'Milwaukee Bucks': { strength: 1570, offense: 118.5 },
  'Dallas Mavericks': { strength: 1560, offense: 117.5 },
  'Phoenix Suns': { strength: 1545, offense: 116.5 },
  'New York Knicks': { strength: 1540, offense: 112.5 },
  'Cleveland Cavaliers': { strength: 1530, offense: 112.0 },
  'Los Angeles Lakers': { strength: 1515, offense: 115.5 },
  'Golden State Warriors': { strength: 1505, offense: 117.0 },
  'Miami Heat': { strength: 1490, offense: 110.5 },
  'Orlando Magic': { strength: 1480, offense: 108.5 },
  'Chicago Bulls': { strength: 1450, offense: 110.0 },
}

const TENNIS_RATINGS: Record<string, TennisRating> = {
  'Jannik Sinner': { strength: 2190 },
  'Carlos Alcaraz': { strength: 2170 },
  'Novak Djokovic': { strength: 2120 },
  'Daniil Medvedev': { strength: 2050 },
  'Alexander Zverev': { strength: 2040 },
  'Andrey Rublev': { strength: 1990 },
  'Casper Ruud': { strength: 1980 },
  'Taylor Fritz': { strength: 1970 },
  'Alex de Minaur': { strength: 1950 },
  'Stefanos Tsitsipas': { strength: 1960 },
  'Hubert Hurkacz': { strength: 1940 },
  'Grigor Dimitrov': { strength: 1930 },
}

/** Leagues interleaved so the timeline below never shows one sport in a block. */
const SPORT_FIXTURES: Fixture[] = [
  { sport: 'soccer', league: 'Premier League', home: 'Arsenal', away: 'Manchester City' },
  { sport: 'basketball', league: 'NBA', home: 'Boston Celtics', away: 'Miami Heat' },
  { sport: 'soccer', league: 'La Liga', home: 'Real Madrid', away: 'Sevilla' },
  { sport: 'tennis', league: 'ATP Tour', home: 'Jannik Sinner', away: 'Grigor Dimitrov' },
  { sport: 'soccer', league: 'Premier League', home: 'Liverpool', away: 'Everton' },
  { sport: 'basketball', league: 'NBA', home: 'Denver Nuggets', away: 'Los Angeles Lakers' },
  { sport: 'soccer', league: 'Premier League', home: 'Chelsea', away: 'Brentford' },
  { sport: 'soccer', league: 'La Liga', home: 'Barcelona', away: 'Getafe' },
  { sport: 'basketball', league: 'NBA', home: 'Oklahoma City Thunder', away: 'Chicago Bulls' },
  { sport: 'tennis', league: 'ATP Tour', home: 'Carlos Alcaraz', away: 'Alexander Zverev' },
  { sport: 'soccer', league: 'Premier League', home: 'Tottenham Hotspur', away: 'Newcastle United' },
  { sport: 'soccer', league: 'La Liga', home: 'Atletico Madrid', away: 'Real Betis' },
  { sport: 'basketball', league: 'NBA', home: 'Milwaukee Bucks', away: 'Orlando Magic' },
  { sport: 'soccer', league: 'Premier League', home: 'Manchester United', away: 'Brighton & Hove Albion' },
  { sport: 'soccer', league: 'La Liga', home: 'Girona', away: 'Valencia' },
  { sport: 'tennis', league: 'ATP Tour', home: 'Novak Djokovic', away: 'Taylor Fritz' },
  { sport: 'basketball', league: 'NBA', home: 'New York Knicks', away: 'Cleveland Cavaliers' },
  { sport: 'soccer', league: 'Premier League', home: 'Aston Villa', away: 'Crystal Palace' },
  { sport: 'soccer', league: 'La Liga', home: 'Athletic Club', away: 'Celta Vigo' },
  { sport: 'basketball', league: 'NBA', home: 'Dallas Mavericks', away: 'Phoenix Suns' },
  { sport: 'soccer', league: 'Premier League', home: 'West Ham United', away: 'Wolverhampton Wanderers' },
  { sport: 'tennis', league: 'ATP Tour', home: 'Daniil Medvedev', away: 'Alex de Minaur' },
  { sport: 'soccer', league: 'La Liga', home: 'Real Sociedad', away: 'Villarreal' },
  { sport: 'soccer', league: 'Premier League', home: 'Nottingham Forest', away: 'Fulham' },
]

function rate<T>(table: Record<string, T>, name: string): T {
  const found = table[name]
  if (!found) throw new Error(`Seed data error: no rating for "${name}"`)
  return found
}

/** Standard normal CDF (Zelen & Severo 26.2.17); |error| < 7.5e-8. */
function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z))
  const density = 0.3989422804014327 * Math.exp((-z * z) / 2)
  const tail =
    density *
    t *
    (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  return z > 0 ? 1 - tail : tail
}

/** Poisson pmf for k = 0..max, built iteratively so no factorial ever overflows. */
function poissonRow(lambda: number, max: number): number[] {
  const row = [Math.exp(-lambda)]
  for (let k = 1; k <= max; k++) row.push((row[k - 1] * lambda) / k)
  return row
}

/**
 * Turn true probabilities into quoted prices.
 *
 * The book is renormalised to sum to exactly 1 first (a fair book), and only
 * then is the margin applied as odds = (1 - HOUSE_EDGE) / p. So sum(1 / odds)
 * is 1 / 0.99 — a 1% overround, identical to every other game here. Odds are
 * stored unrounded so that identity holds exactly; the UI rounds for display.
 */
function priceBook(outcomes: Outcome[]): { label: string; probability: number; odds: number }[] {
  // Clamp before normalising so a lopsided fixture can't produce a 1.001 price
  // or a four-figure one.
  const clamped = outcomes.map((o) => ({ label: o.label, p: Math.min(0.94, Math.max(0.02, o.p)) }))
  const sum = clamped.reduce((total, o) => total + o.p, 0)
  return clamped.map((o) => {
    const probability = o.p / sum
    return { label: o.label, probability, odds: (1 - HOUSE_EDGE) / probability }
  })
}

const GOALS_MAX = 12

/**
 * Football: one Poisson scoreline matrix drives all three markets, so the match
 * result, the goals line and BTTS can never contradict each other. Scoring rates
 * come from each side's attack rating, shifted by the Elo gap and a home boost.
 */
function footballMarkets(fixture: Fixture): DraftMarket[] {
  const home = rate(FOOTBALL_RATINGS, fixture.home)
  const away = rate(FOOTBALL_RATINGS, fixture.away)
  const edge = (home.strength - away.strength) / 400
  const lambdaHome = home.attack * 1.12 * Math.exp(0.42 * edge)
  const lambdaAway = away.attack * 0.94 * Math.exp(-0.42 * edge)
  const rowHome = poissonRow(lambdaHome, GOALS_MAX)
  const rowAway = poissonRow(lambdaAway, GOALS_MAX)

  let mass = 0
  let pHome = 0
  let pDraw = 0
  let pAway = 0
  let pOver = 0
  let pBtts = 0
  for (let h = 0; h <= GOALS_MAX; h++) {
    for (let a = 0; a <= GOALS_MAX; a++) {
      const p = rowHome[h] * rowAway[a]
      mass += p
      if (h > a) pHome += p
      else if (h === a) pDraw += p
      else pAway += p
      if (h + a >= 3) pOver += p
      if (h >= 1 && a >= 1) pBtts += p
    }
  }
  // Divide out the truncated tail (~1e-9) so 1X2 sums to exactly 1.
  const over = pOver / mass
  const btts = pBtts / mass

  return [
    {
      kind: '1x2',
      name: 'Match Result',
      outcomes: [
        { label: fixture.home, p: pHome / mass },
        { label: 'Draw', p: pDraw / mass },
        { label: fixture.away, p: pAway / mass },
      ],
    },
    {
      kind: 'totals',
      name: 'Over/Under 2.5 Goals',
      outcomes: [
        { label: 'Over 2.5', p: over },
        { label: 'Under 2.5', p: 1 - over },
      ],
    },
    {
      kind: 'btts',
      name: 'Both Teams To Score',
      outcomes: [
        { label: 'Yes', p: btts },
        { label: 'No', p: 1 - btts },
      ],
    },
  ]
}

/**
 * Basketball: no draw market — an NBA game cannot end level, so the moneyline is
 * two-way. Margin is normal around the Elo gap plus home court; the points line
 * is hung at the nearest half-point above the two offensive ratings combined.
 */
function basketballMarkets(fixture: Fixture): DraftMarket[] {
  const home = rate(BASKETBALL_RATINGS, fixture.home)
  const away = rate(BASKETBALL_RATINGS, fixture.away)
  const expectedMargin = (home.strength - away.strength) / 25 + 2.6 // ~2.6 pts of home court
  const pHome = normalCdf(expectedMargin / 12) // margin sd ≈ 12 points
  const expectedTotal = home.offense + away.offense
  const line = Math.round(expectedTotal) + 0.5
  const over = 1 - normalCdf((line - expectedTotal) / 18) // total sd ≈ 18 points

  return [
    {
      kind: '1x2',
      name: 'Moneyline',
      outcomes: [
        { label: fixture.home, p: pHome },
        { label: fixture.away, p: 1 - pHome },
      ],
    },
    {
      kind: 'totals',
      name: `Over/Under ${line} Points`,
      outcomes: [
        { label: `Over ${line}`, p: over },
        { label: `Under ${line}`, p: 1 - over },
      ],
    },
  ]
}

/**
 * Tennis: two-way only, there is no draw in a match. Neutral court, so no home
 * advantage. The games line keys off how close the match is — evenly matched
 * players go long, a mismatch is over quickly.
 */
function tennisMarkets(fixture: Fixture): DraftMarket[] {
  const home = rate(TENNIS_RATINGS, fixture.home)
  const away = rate(TENNIS_RATINGS, fixture.away)
  const pHome = 1 / (1 + 10 ** ((away.strength - home.strength) / 400))
  const closeness = 1 - Math.abs(2 * pHome - 1)
  const expectedGames = 18.5 + 7 * closeness
  const line = Math.round(expectedGames) + 0.5
  const over = 1 - normalCdf((line - expectedGames) / 3.6)

  return [
    {
      kind: '1x2',
      name: 'Match Winner',
      outcomes: [
        { label: fixture.home, p: pHome },
        { label: fixture.away, p: 1 - pHome },
      ],
    },
    {
      kind: 'totals',
      name: `Over/Under ${line} Games`,
      outcomes: [
        { label: `Over ${line}`, p: over },
        { label: `Under ${line}`, p: 1 - over },
      ],
    },
  ]
}

function marketsFor(fixture: Fixture): DraftMarket[] {
  switch (fixture.sport) {
    case 'soccer':
      return footballMarkets(fixture)
    case 'basketball':
      return basketballMarkets(fixture)
    case 'tennis':
      return tennisMarkets(fixture)
  }
}

/**
 * Quadratic spread: the first fixtures start within minutes, so a demo session
 * actually watches an event go live and settle, while the last is ~3 days out
 * and stays open for browsing.
 */
function kickoffAt(index: number, count: number, now: number): Date {
  const fraction = count > 1 ? index / (count - 1) : 0
  const minutes = 4 + Math.round(4316 * fraction ** 2.2)
  return new Date(now + minutes * 60_000)
}

async function seedSportsbook() {
  if ((await prisma.sportEvent.count()) > 0) {
    console.log('  sport events: already seeded, skipped')
    return
  }

  const now = Date.now()
  let markets = 0
  let selections = 0

  for (let i = 0; i < SPORT_FIXTURES.length; i++) {
    const fixture = SPORT_FIXTURES[i]
    const drafts = marketsFor(fixture)
    // Committed now, revealed at settlement — the scoreline is drawn from this
    // seed, so it is fixed before anyone can back an outcome.
    const serverSeed = generateServerSeed()

    await prisma.sportEvent.create({
      data: {
        sport: fixture.sport,
        league: fixture.league,
        homeTeam: fixture.home,
        awayTeam: fixture.away,
        startsAt: kickoffAt(i, SPORT_FIXTURES.length, now),
        serverSeed,
        hash: hashServerSeed(serverSeed),
        markets: {
          create: drafts.map((market) => ({
            kind: market.kind,
            name: market.name,
            selections: { create: priceBook(market.outcomes) },
          })),
        },
      },
    })

    markets += drafts.length
    selections += drafts.reduce((total, market) => total + market.outcomes.length, 0)
  }

  const leagues = new Set(SPORT_FIXTURES.map((f) => f.league)).size
  console.log(
    `  sport events: ${SPORT_FIXTURES.length} across ${leagues} leagues (${markets} markets, ${selections} selections)`,
  )
}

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

const PREDICTION_ASSETS = ['BTC', 'ETH', 'SOL']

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
