import 'server-only'
import { randomInt } from 'crypto'
import { prisma } from './db'
import { credit, debit, trackWager } from './wallet'
import { publish } from './events'
import { HOUSE_EDGE } from './constants'
import { floats, generateServerSeed, hashServerSeed } from './provably-fair'
import { fromMinor, isCurrency } from './currencies'
import { MAX_PAYOUT_MULTIPLIER, MIN_WAGER } from './bet-engine'

/**
 * Sportsbook engine.
 *
 * HONESTY NOTE, up front: this build has no network access, no odds feed and no
 * results service. Every fixture, price and scoreline here is SIMULATED on this
 * server. What keeps that from being arbitrary is the same commit-reveal scheme
 * the casino games use:
 *
 *   1. When a fixture is created the server draws a 32-byte `serverSeed` and
 *      publishes only `hash = sha256(serverSeed)`.
 *   2. The two teams' scoring rates are derived from that PUBLIC `hash`, so the
 *      prices on offer are reproducible by anyone, before a single bet is taken.
 *   3. The final score is drawn from the SECRET `serverSeed` using the very same
 *      distributions the prices were built from. The seed is fixed before betting
 *      opens, so no bet can steer a result.
 *   4. On settlement `serverSeed` is revealed, and anyone can recompute both the
 *      prices and the score and check the book never moved.
 *
 * The margin is the same 1% taken by dice, limbo, plinko, wheel and crash:
 * fair decimal odds are 1/p, offered odds are 0.99/p, so the book's implied
 * probabilities sum to 1/0.99 rather than 1. See `assertBookMargin`.
 */

export class SportsError extends Error {
  status = 400
}

export type SportMarketKind = '1x2' | 'totals' | 'btts'
export type SelectionResult = 'pending' | 'won' | 'lost' | 'void'
export type SportBetStatus = 'open' | 'won' | 'lost' | 'void'

/** A slip may hold at most this many legs. */
export const MAX_LEGS = 12

/** Label used for the draw leg of a 1X2 market. Settlement matches on it. */
export const DRAW_LABEL = 'Draw'

// ---------------------------------------------------------------------------
// Pricing
// ---------------------------------------------------------------------------

/**
 * Rescale a set of outcome probabilities so they sum to exactly 1. Every market
 * is normalised before it is priced, which is what makes the margin below exact
 * rather than "about 1%".
 */
export function normalizeProbabilities(probs: number[]): number[] {
  let total = 0
  for (const p of probs) {
    if (!Number.isFinite(p) || p <= 0) throw new Error(`Probability must be positive, got ${p}`)
    total += p
  }
  return probs.map((p) => p / total)
}

/**
 * Price a market. Fair odds for an outcome are 1/p; we offer (1 - edge)/p, which
 * hands the house exactly `HOUSE_EDGE` no matter which leg a punter backs.
 *
 * The resulting book is over-round by design: sum(1/odds_i) = 1/0.99 ≈ 1.0101.
 */
export function oddsFromProbabilities(probs: number[]): number[] {
  const normalized = normalizeProbabilities(probs)
  const odds = normalized.map((p) => (1 - HOUSE_EDGE) / p)
  if (process.env.NODE_ENV !== 'production') assertBookMargin(odds)
  return odds
}

/**
 * Dev-time guard, in the spirit of the plinko/wheel RTP assertions: if anybody
 * ever hand-edits a market's prices the overround stops being exactly 1% and
 * this throws instead of quietly changing the house edge.
 */
export function assertBookMargin(odds: number[]): void {
  const implied = odds.reduce((sum, o) => sum + 1 / o, 0)
  const expected = 1 / (1 - HOUSE_EDGE)
  if (Math.abs(implied - expected) > 1e-9) {
    throw new Error(
      `Sports book margin drifted: implied probability sums to ${implied.toFixed(12)}, expected ${expected.toFixed(12)}`,
    )
  }
}

/**
 * Odds are a pricing input, so they are a Float — but they must never multiply a
 * balance directly. This is the integer-scaling pattern bet-engine.ts uses for
 * multipliers, at 1e-6 rather than 1e-2: a 12-leg parlay's combined odds run into
 * the hundreds or thousands, where two decimal places of rounding would be worth
 * real money to one side or the other.
 */
const ODDS_SCALE = 1_000_000n

export function payoutFor(stake: bigint, odds: number): bigint {
  if (!Number.isFinite(odds) || odds <= 0) return 0n
  return (stake * BigInt(Math.round(odds * Number(ODDS_SCALE)))) / ODDS_SCALE
}

// ---------------------------------------------------------------------------
// The match model
//
// Scores are drawn as two independent Poisson counts, the standard toy model for
// low-scoring sports. Independence is an approximation (real results correlate),
// but it is applied CONSISTENTLY: the same two truncated PMFs generate the market
// probabilities and the final score, so the odds on offer are exactly the
// simulator's own chances, priced down by the 1% edge and nothing else.
// ---------------------------------------------------------------------------

/** Scores above this are folded into the top bucket, for both pricing and drawing. */
const MAX_SCORE = 10

const MIN_STRENGTH = 0.7
const MAX_STRENGTH = 1.5
const MIN_RATE = 0.25
const MAX_RATE = 5

/** HMAC context strings. Public `hash` keys the prices, secret seed keys the score. */
const STRENGTH_CONTEXT = 'sports:strength:v1'
const SCORE_CONTEXT = 'sports:score:v1'

export interface MatchModel {
  /** Expected goals for each side. Derived from the public hash, so publishable. */
  lambdaHome: number
  lambdaAway: number
  pmfHome: number[]
  pmfAway: number[]
}

export interface Scoreline {
  home: number
  away: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * Poisson PMF truncated at MAX_SCORE and renormalised. Renormalising (rather than
 * dumping the tail on the last bucket) matters: `drawFromPmf` samples this exact
 * array, so pricing and settlement cannot disagree by even a rounding error.
 */
function poissonPmf(lambda: number): number[] {
  const out: number[] = []
  let term = Math.exp(-lambda)
  let total = 0
  for (let k = 0; k <= MAX_SCORE; k++) {
    out.push(term)
    total += term
    term *= lambda / (k + 1)
  }
  return out.map((p) => p / total)
}

function drawFromPmf(u: number, pmf: number[]): number {
  let cdf = 0
  for (let k = 0; k < pmf.length; k++) {
    cdf += pmf[k]
    if (u < cdf) return k
  }
  return pmf.length - 1
}

/**
 * Team strengths, and therefore every price on the board, come from the PUBLIC
 * commitment hash. Anyone holding the hash can recompute the whole market and
 * confirm the book is 0.99/p on every leg — before the event even starts.
 */
export function matchModel(hash: string, profile: SportProfile): MatchModel {
  const [uh, ua] = floats(hash, STRENGTH_CONTEXT, 0, 2)
  const strengthHome = MIN_STRENGTH + uh * (MAX_STRENGTH - MIN_STRENGTH)
  const strengthAway = MIN_STRENGTH + ua * (MAX_STRENGTH - MIN_STRENGTH)

  const lambdaHome = clamp(profile.baseRate * profile.homeAdvantage * (strengthHome / strengthAway), MIN_RATE, MAX_RATE)
  const lambdaAway = clamp(profile.baseRate * (strengthAway / strengthHome), MIN_RATE, MAX_RATE)

  return { lambdaHome, lambdaAway, pmfHome: poissonPmf(lambdaHome), pmfAway: poissonPmf(lambdaAway) }
}

/**
 * The scoreline. Drawn from the SECRET server seed, through the same PMFs the
 * prices were built from. Committed before betting opens, revealed on settle.
 */
export function scoreFromSeed(serverSeed: string, model: MatchModel): Scoreline {
  const [uh, ua] = floats(serverSeed, SCORE_CONTEXT, 0, 2)
  return { home: drawFromPmf(uh, model.pmfHome), away: drawFromPmf(ua, model.pmfAway) }
}

// ---------------------------------------------------------------------------
// Market construction
// ---------------------------------------------------------------------------

export interface SelectionBlueprint {
  label: string
  probability: number
  odds: number
}

export interface MarketBlueprint {
  kind: SportMarketKind
  name: string
  selections: SelectionBlueprint[]
}

function price(labels: string[], probs: number[]): SelectionBlueprint[] {
  const normalized = normalizeProbabilities(probs)
  const odds = oddsFromProbabilities(normalized)
  return labels.map((label, i) => ({ label, probability: normalized[i], odds: odds[i] }))
}

/**
 * All three markets fall out of one joint score matrix, so they are internally
 * coherent: you cannot find an arbitrage between the 1X2 and the totals line,
 * because they are two views of the same distribution.
 */
export function buildMarkets(
  profile: SportProfile,
  model: MatchModel,
  homeTeam: string,
  awayTeam: string,
): MarketBlueprint[] {
  const { pmfHome, pmfAway } = model
  const line = profile.totalsLine

  let pHome = 0
  let pDraw = 0
  let pAway = 0
  let pOver = 0
  let pUnder = 0

  for (let i = 0; i < pmfHome.length; i++) {
    for (let j = 0; j < pmfAway.length; j++) {
      const joint = pmfHome[i] * pmfAway[j]
      if (i > j) pHome += joint
      else if (i === j) pDraw += joint
      else pAway += joint
      if (i + j > line) pOver += joint
      else pUnder += joint
    }
  }

  // Both teams to score, under the same independence assumption.
  const pBttsYes = (1 - pmfHome[0]) * (1 - pmfAway[0])
  const pBttsNo = 1 - pBttsYes

  return [
    {
      kind: '1x2',
      name: 'Match Result',
      selections: price([homeTeam, DRAW_LABEL, awayTeam], [pHome, pDraw, pAway]),
    },
    {
      kind: 'totals',
      name: `Total ${profile.scoreNoun}`,
      selections: price([`Over ${line}`, `Under ${line}`], [pOver, pUnder]),
    },
    {
      kind: 'btts',
      name: profile.bttsName,
      selections: price(['Yes', 'No'], [pBttsYes, pBttsNo]),
    },
  ]
}

// ---------------------------------------------------------------------------
// Fixture catalogue
//
// Teams are city / region names rather than real club names — these are invented
// fixtures, and labelling them with real clubs would imply a data feed we do not
// have. Only sports whose scoring fits the 1X2 + Over/Under + BTTS market set are
// listed; basketball and tennis need a different market family and are out of
// scope for this engine.
// ---------------------------------------------------------------------------

export interface SportProfile {
  sport: string
  league: string
  teams: string[]
  /** League-average scoring rate per side, before the strength adjustment. */
  baseRate: number
  homeAdvantage: number
  /** Half-line, so a total can never land exactly on it and push. */
  totalsLine: number
  scoreNoun: string
  bttsName: string
}

export const SPORT_PROFILES: SportProfile[] = [
  {
    sport: 'soccer',
    league: 'England Premier',
    teams: ['London', 'Manchester', 'Liverpool', 'Birmingham', 'Newcastle', 'Leeds', 'Brighton', 'Nottingham', 'Sheffield', 'Bristol'],
    baseRate: 1.36,
    homeAdvantage: 1.18,
    totalsLine: 2.5,
    scoreNoun: 'Goals 2.5',
    bttsName: 'Both Teams to Score',
  },
  {
    sport: 'soccer',
    league: 'Spain Primera',
    teams: ['Madrid', 'Barcelona', 'Sevilla', 'Valencia', 'Bilbao', 'Vigo', 'Girona', 'Zaragoza', 'Granada', 'Malaga'],
    baseRate: 1.3,
    homeAdvantage: 1.2,
    totalsLine: 2.5,
    scoreNoun: 'Goals 2.5',
    bttsName: 'Both Teams to Score',
  },
  {
    sport: 'soccer',
    league: 'Italy Serie',
    teams: ['Milano', 'Roma', 'Napoli', 'Torino', 'Firenze', 'Bologna', 'Genova', 'Bergamo', 'Udine', 'Verona'],
    baseRate: 1.24,
    homeAdvantage: 1.16,
    totalsLine: 2.5,
    scoreNoun: 'Goals 2.5',
    bttsName: 'Both Teams to Score',
  },
  {
    sport: 'soccer',
    league: 'Germany Bundes',
    teams: ['Munchen', 'Dortmund', 'Leipzig', 'Berlin', 'Frankfurt', 'Stuttgart', 'Bremen', 'Koln', 'Freiburg', 'Mainz'],
    baseRate: 1.52,
    homeAdvantage: 1.14,
    totalsLine: 2.5,
    scoreNoun: 'Goals 2.5',
    bttsName: 'Both Teams to Score',
  },
  {
    sport: 'esports',
    league: 'Global Masters',
    teams: ['Vortex', 'Nebula', 'Ronin', 'Phantom', 'Cobalt', 'Sentinel', 'Apex', 'Hydra', 'Zenith', 'Onyx'],
    baseRate: 1.15,
    homeAdvantage: 1.05,
    totalsLine: 2.5,
    scoreNoun: 'Maps 2.5',
    bttsName: 'Both Teams to Win a Map',
  },
]

const PROFILE_BY_LEAGUE = new Map(SPORT_PROFILES.map((p) => [p.league, p]))
const PROFILE_BY_SPORT = new Map(SPORT_PROFILES.map((p) => [p.sport, p]))

/** Never throws — an unrecognised fixture still has to be settleable. */
export function profileFor(sport: string, league: string): SportProfile {
  return PROFILE_BY_LEAGUE.get(league) ?? PROFILE_BY_SPORT.get(sport) ?? SPORT_PROFILES[0]
}

// ---------------------------------------------------------------------------
// Fixture scheduling
// ---------------------------------------------------------------------------

/** Keep at least this many un-started fixtures on the board. */
const UPCOMING_TARGET = 24
const FIRST_KICKOFF_MS = 90_000
const KICKOFF_SPACING_MS = 150_000
const KICKOFF_JITTER_MS = 90_000

interface SportsRuntime {
  fixtures?: Promise<void>
  settle?: Promise<number>
}

// Pinned to globalThis for the same reason the crash engine is: route modules get
// duplicated under HMR, and two copies of an in-flight guard guard nothing.
const globalForSports = globalThis as unknown as { bcSports?: SportsRuntime }
const runtime: SportsRuntime = (globalForSports.bcSports ??= {})

function shuffle<T>(items: T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1)
    const tmp = out[i]
    out[i] = out[j]
    out[j] = tmp
  }
  return out
}

/**
 * Top the board up when it runs low. Idempotent and single-flight, so the lazy
 * call every request makes costs one COUNT when there is nothing to do.
 */
export async function ensureFixtures(): Promise<void> {
  if (runtime.fixtures) return runtime.fixtures
  runtime.fixtures = createFixtures().finally(() => {
    runtime.fixtures = undefined
  })
  return runtime.fixtures
}

async function createFixtures(): Promise<void> {
  const now = new Date()
  const upcoming = await prisma.sportEvent.count({ where: { status: 'scheduled', startsAt: { gt: now } } })
  if (upcoming >= UPCOMING_TARGET) return

  const latest = await prisma.sportEvent.findFirst({
    where: { startsAt: { gt: now } },
    orderBy: { startsAt: 'desc' },
    select: { startsAt: true },
  })

  let at = Math.max(latest?.startsAt.getTime() ?? 0, Date.now() + FIRST_KICKOFF_MS)

  const pairings = shuffle(
    SPORT_PROFILES.flatMap((profile) => {
      const teams = shuffle(profile.teams)
      const fixtures: { profile: SportProfile; home: string; away: string }[] = []
      for (let i = 0; i + 1 < teams.length; i += 2) {
        fixtures.push({ profile, home: teams[i], away: teams[i + 1] })
      }
      return fixtures
    }),
  )

  for (const pairing of pairings) {
    // Commit first: the seed exists, and its hash is fixed, before the prices that
    // are derived from it and long before anyone can bet on them.
    const serverSeed = generateServerSeed()
    const hash = hashServerSeed(serverSeed)
    const model = matchModel(hash, pairing.profile)
    const markets = buildMarkets(pairing.profile, model, pairing.home, pairing.away)

    await prisma.sportEvent.create({
      data: {
        sport: pairing.profile.sport,
        league: pairing.profile.league,
        homeTeam: pairing.home,
        awayTeam: pairing.away,
        startsAt: new Date(at),
        serverSeed,
        hash,
        markets: {
          create: markets.map((market) => ({
            kind: market.kind,
            name: market.name,
            selections: {
              create: market.selections.map((s) => ({
                label: s.label,
                odds: s.odds,
                probability: s.probability,
              })),
            },
          })),
        },
      },
    })

    at += KICKOFF_SPACING_MS + randomInt(0, KICKOFF_JITTER_MS)
  }
}

// ---------------------------------------------------------------------------
// Bet placement
// ---------------------------------------------------------------------------

export interface PlacedLeg {
  selectionId: string
  label: string
  odds: number
  market: string
  marketKind: string
  eventId: string
  fixture: string
  startsAt: Date
}

export interface PlacedSportsBet {
  betId: string
  currency: string
  stake: string
  combinedOdds: number
  potentialPayout: string
  balance: string
  legs: PlacedLeg[]
}

/**
 * Place a single or an accumulator.
 *
 * Everything — validation, stake debit, turnover, slip and legs — happens inside
 * ONE transaction. Validation is re-run in there rather than before it, so a
 * fixture that kicks off (or a price that moves) between the read and the write
 * cannot slip a bet through at a stale number.
 */
export async function placeSportsBet(params: {
  userId: string
  username: string
  currency: string
  stake: bigint
  selectionIds: string[]
}): Promise<PlacedSportsBet> {
  const { userId, currency, stake, selectionIds } = params

  if (!isCurrency(currency)) throw new SportsError(`Unsupported currency: ${currency}`)
  if (stake < MIN_WAGER) throw new SportsError(`Minimum stake is ${fromMinor(MIN_WAGER, currency)} ${currency}`)
  if (selectionIds.length === 0) throw new SportsError('Add at least one selection to your slip')
  if (selectionIds.length > MAX_LEGS) throw new SportsError(`A slip holds at most ${MAX_LEGS} legs`)
  if (new Set(selectionIds).size !== selectionIds.length) throw new SportsError('That selection is already on your slip')

  const placed = await prisma.$transaction(async (tx) => {
    const selections = await tx.sportSelection.findMany({
      where: { id: { in: selectionIds } },
      include: { market: { include: { event: true } } },
    })
    if (selections.length !== selectionIds.length) {
      throw new SportsError('A selection on your slip is no longer available')
    }

    const now = Date.now()
    const seenEvents = new Set<string>()

    for (const selection of selections) {
      const event = selection.market.event
      const fixture = `${event.homeTeam} v ${event.awayTeam}`
      if (selection.result !== 'pending') throw new SportsError(`${fixture} has already been settled`)
      if (selection.market.status !== 'open') throw new SportsError(`${selection.market.name} is suspended on ${fixture}`)
      if (event.status !== 'scheduled' || event.startsAt.getTime() <= now) {
        throw new SportsError(`Betting is closed on ${fixture}`)
      }
      // Two outcomes of one match are not independent, so they cannot be parlayed.
      if (seenEvents.has(event.id)) throw new SportsError('You cannot combine two outcomes from the same match')
      seenEvents.add(event.id)
    }

    const combinedOdds = selections.reduce((product, s) => product * s.odds, 1)
    if (combinedOdds > MAX_PAYOUT_MULTIPLIER) throw new SportsError('Potential payout exceeds the table maximum')
    const potentialPayout = payoutFor(stake, combinedOdds)

    const bet = await tx.sportBet.create({
      data: {
        userId,
        currency,
        stake,
        potentialPayout,
        combinedOdds,
        legs: {
          // Frozen at placement: a later price move never re-values a placed bet.
          create: selections.map((s) => ({ selectionId: s.id, oddsAtPlacement: s.odds })),
        },
      },
    })

    await debit(tx, userId, currency, stake, 'wager', bet.id)
    await trackWager(tx, userId, currency, stake)

    const balance = await tx.balance.findUniqueOrThrow({
      where: { userId_currency: { userId, currency } },
      select: { amount: true },
    })

    return { bet, combinedOdds, potentialPayout, balance: balance.amount, selections }
  })

  return {
    betId: placed.bet.id,
    currency,
    stake: fromMinor(stake, currency),
    combinedOdds: placed.combinedOdds,
    potentialPayout: fromMinor(placed.potentialPayout, currency),
    balance: fromMinor(placed.balance, currency),
    legs: placed.selections.map((s) => ({
      selectionId: s.id,
      label: s.label,
      odds: s.odds,
      market: s.market.name,
      marketKind: s.market.kind,
      eventId: s.market.event.id,
      fixture: `${s.market.event.homeTeam} v ${s.market.event.awayTeam}`,
      startsAt: s.market.event.startsAt,
    })),
  }
}

// ---------------------------------------------------------------------------
// Settlement
// ---------------------------------------------------------------------------

/** Did this selection come in? Pure function of the label and the final score. */
export function selectionWins(
  kind: string,
  label: string,
  event: { homeTeam: string; awayTeam: string },
  score: Scoreline,
): boolean {
  switch (kind) {
    case '1x2': {
      if (label === event.homeTeam) return score.home > score.away
      if (label === event.awayTeam) return score.away > score.home
      if (label === DRAW_LABEL) return score.home === score.away
      throw new Error(`Unrecognised 1x2 selection label: ${label}`)
    }
    case 'totals': {
      const parsed = /^(Over|Under) (\d+(?:\.\d+)?)$/.exec(label)
      if (!parsed) throw new Error(`Unrecognised totals selection label: ${label}`)
      const total = score.home + score.away
      const line = Number(parsed[2])
      return parsed[1] === 'Over' ? total > line : total < line
    }
    case 'btts': {
      const both = score.home > 0 && score.away > 0
      if (label === 'Yes') return both
      if (label === 'No') return !both
      throw new Error(`Unrecognised btts selection label: ${label}`)
    }
    default:
      throw new Error(`Unrecognised market kind: ${kind}`)
  }
}

export interface EventSettlement {
  eventId: string
  fixture: string
  homeScore: number
  awayScore: number
  /** Revealed here, so the score can be recomputed and checked. */
  serverSeed: string
  betsSettled: number
}

/**
 * Settle one fixture: derive the score from the revealed seed, mark every
 * selection, then resolve any slip that is now fully determined.
 *
 * The event row doubles as the lock. The status flip is a guarded `updateMany`,
 * so two concurrent lazy-settle requests cannot both pay out the same match.
 */
export async function settleEvent(eventId: string): Promise<EventSettlement | null> {
  const event = await prisma.sportEvent.findUnique({
    where: { id: eventId },
    include: { markets: { include: { selections: { select: { id: true, label: true } } } } },
  })
  if (!event || event.status === 'settled') return null

  const profile = profileFor(event.sport, event.league)
  const score = scoreFromSeed(event.serverSeed, matchModel(event.hash, profile))

  const won: string[] = []
  const lost: string[] = []
  const voided: string[] = []

  for (const market of event.markets) {
    for (const selection of market.selections) {
      // A market pulled before kick-off pays nobody and costs nobody: its legs
      // void out and drop from whatever slips they were on.
      if (market.status === 'suspended') {
        voided.push(selection.id)
      } else if (selectionWins(market.kind, selection.label, event, score)) {
        won.push(selection.id)
      } else {
        lost.push(selection.id)
      }
    }
  }

  const claimed = await prisma.$transaction(async (tx) => {
    const lock = await tx.sportEvent.updateMany({
      where: { id: event.id, status: { not: 'settled' } },
      data: { status: 'settled', homeScore: score.home, awayScore: score.away, settledAt: new Date() },
    })
    if (lock.count === 0) return false

    if (won.length) await tx.sportSelection.updateMany({ where: { id: { in: won } }, data: { result: 'won' } })
    if (lost.length) await tx.sportSelection.updateMany({ where: { id: { in: lost } }, data: { result: 'lost' } })
    if (voided.length) await tx.sportSelection.updateMany({ where: { id: { in: voided } }, data: { result: 'void' } })
    await tx.sportMarket.updateMany({ where: { eventId: event.id }, data: { status: 'settled' } })
    return true
  })
  if (!claimed) return null

  const betsSettled = await settlePendingBets()

  return {
    eventId: event.id,
    fixture: `${event.homeTeam} v ${event.awayTeam}`,
    homeScore: score.home,
    awayScore: score.away,
    serverSeed: event.serverSeed,
    betsSettled,
  }
}

const SETTLE_BATCH = 500

/**
 * Resolve every open slip whose legs are all decided.
 *
 * Driving this off the legs rather than off one event means it is also the repair
 * path: a slip left open by a crash mid-settlement is picked up on the next call,
 * and a parlay only resolves once its LAST fixture is in.
 */
export async function settlePendingBets(): Promise<number> {
  const bets = await prisma.sportBet.findMany({
    where: { status: 'open', legs: { none: { selection: { result: 'pending' } } } },
    include: {
      legs: { select: { oddsAtPlacement: true, selection: { select: { result: true } } } },
      user: { select: { username: true } },
    },
    take: SETTLE_BATCH,
  })

  let settled = 0
  for (const bet of bets) {
    if (bet.legs.length === 0) continue

    const live = bet.legs.filter((leg) => leg.selection.result !== 'void')
    const voidCount = bet.legs.length - live.length

    let status: SportBetStatus
    let effectiveOdds: number
    if (live.some((leg) => leg.selection.result === 'lost')) {
      // One dead leg kills the whole slip.
      status = 'lost'
      effectiveOdds = 0
    } else if (live.length === 0) {
      // Everything voided: stake back, no margin taken.
      status = 'void'
      effectiveOdds = 1
    } else {
      status = 'won'
      effectiveOdds = live.reduce((product, leg) => product * leg.oddsAtPlacement, 1)
    }

    const payout = status === 'lost' ? 0n : payoutFor(bet.stake, effectiveOdds)

    const result = await prisma.$transaction(async (tx) => {
      const lock = await tx.sportBet.updateMany({
        where: { id: bet.id, status: 'open' },
        data: {
          status,
          payout,
          settledAt: new Date(),
          // Voided legs drop out, so the slip is re-priced on what actually ran.
          ...(voidCount > 0 && status !== 'lost' ? { combinedOdds: effectiveOdds } : {}),
        },
      })
      if (lock.count === 0) return null
      if (payout > 0n) await credit(tx, bet.userId, bet.currency, payout, 'payout', bet.id)
      return { status, payout }
    })
    if (!result) continue

    settled++

    if (result.status === 'won') {
      publish('bets', {
        id: bet.id,
        username: bet.user.username,
        game: 'sports',
        currency: bet.currency,
        wager: fromMinor(bet.stake, bet.currency),
        multiplier: effectiveOdds,
        payout: fromMinor(result.payout, bet.currency),
        profit: fromMinor(result.payout - bet.stake, bet.currency),
        won: true,
        at: Date.now(),
      })
    }
  }

  return settled
}

/**
 * Settle every fixture past its kick-off time.
 *
 * There is no cron in this build, so the API routes call this lazily on each
 * request. It is single-flight and costs one indexed query when nothing is due.
 */
export async function settleDueEvents(): Promise<number> {
  if (runtime.settle) return runtime.settle
  runtime.settle = runDueSettlement().finally(() => {
    runtime.settle = undefined
  })
  return runtime.settle
}

async function runDueSettlement(): Promise<number> {
  const due = await prisma.sportEvent.findMany({
    where: { status: { not: 'settled' }, startsAt: { lte: new Date() } },
    orderBy: { startsAt: 'asc' },
    select: { id: true },
    take: 100,
  })

  let count = 0
  for (const event of due) {
    const settlement = await settleEvent(event.id)
    if (settlement) count++
  }

  // Also sweeps slips orphaned by a restart part-way through settlement.
  if (count === 0) await settlePendingBets()
  return count
}

// ---------------------------------------------------------------------------
// Dev-time margin guard
//
// Runs the whole pricing pipeline over a spread of fixtures and proves that every
// market the engine can build carries exactly the same 1% overround as the rest
// of the casino. If someone re-tunes a profile or hand-edits a market, this
// throws at import time in dev rather than quietly changing the house edge.
// ---------------------------------------------------------------------------

if (process.env.NODE_ENV !== 'production') {
  const probes = ['probe-0', 'probe-1', 'probe-2', 'probe-3', 'probe-4', 'probe-5', 'probe-6', 'probe-7']
  for (const profile of SPORT_PROFILES) {
    for (const probe of probes) {
      const model = matchModel(probe, profile)
      for (const market of buildMarkets(profile, model, 'Home', 'Away')) {
        assertBookMargin(market.selections.map((s) => s.odds))

        const totalProbability = market.selections.reduce((sum, s) => sum + s.probability, 0)
        if (Math.abs(totalProbability - 1) > 1e-9) {
          throw new Error(
            `Sports market ${profile.league}/${market.kind} probabilities sum to ${totalProbability}, expected 1`,
          )
        }
        for (const selection of market.selections) {
          if (Math.abs(selection.odds - (1 - HOUSE_EDGE) / selection.probability) > 1e-9) {
            throw new Error(`Sports selection ${market.kind}/${selection.label} is not priced at 0.99 / probability`)
          }
        }
      }
    }
  }
}
