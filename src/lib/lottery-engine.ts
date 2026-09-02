import 'server-only'
import { prisma } from './db'
import { credit, debit, trackWager } from './wallet'
import { publish } from './events'
import { DEFAULT_CURRENCY, UNIT, fromMinor, isCurrency } from './currencies'
import { HOUSE_EDGE } from './constants'
import { floats, generateServerSeed, hashServerSeed } from './provably-fair'
import { shuffleFromFloats } from './games/shuffle'

/**
 * Provably fair 5/35 lottery.
 *
 * Format: the player picks 5 distinct numbers from 1…35, the house draws 5.
 * Prizes are FIXED-ODDS multipliers on the ticket price by match count, not a
 * pari-mutuel pool — same fixed-payout shape as every other game here, and far
 * lower variance for the player (your prize never depends on how many other
 * people happened to buy in).
 *
 * Fairness follows the crash-round pattern: a draw generates a `serverSeed` and
 * publishes `sha256(serverSeed)` the moment it opens — before a single ticket
 * exists — so the winning numbers are already fixed while tickets are on sale.
 * The seed is revealed with the result, and anyone can recompute the draw with
 * `lotteryNumbersFromSeed()`.
 */

export class LotteryError extends Error {
  status = 400
}

/** Numbers run 1…35 and the player picks 5 of them. */
export const LOTTERY_POOL_SIZE = 35
export const LOTTERY_PICK_COUNT = 5

/** 10 minutes — short enough that a demo session sees several full draws. */
export const LOTTERY_DRAW_INTERVAL_MS = 10 * 60 * 1000

/**
 * One whole unit of whichever currency the player buys in (1e8 minor units).
 * The `LotteryDraw` row records this in the reference currency; each ticket
 * stores its own currency and the price actually paid.
 */
export const LOTTERY_TICKET_PRICE = UNIT

/** Public, fixed client seed — the draw's entropy comes entirely from the committed server seed. */
export const LOTTERY_CLIENT_SEED = 'bc-lottery'

// ---------------------------------------------------------------------------
// PAYTABLE — calibrated to exactly 99% RTP (a flat 1% house edge)
//
//   Total combinations   C(35,5) = 324,632
//   P(match k)           C(5,k) * C(30,5-k) / C(35,5)
//
//     k   C(5,k)*C(30,5-k)   combinations   probability     odds
//     0   1 * 142,506             142,506   0.43897706      1 in 2.28
//     1   5 *  27,405             137,025   0.42209332      1 in 2.37
//     2   10 *  4,060              40,600   0.12506469      1 in 8.00
//     3   10 *    435               4,350   0.01339979      1 in 74.63
//     4   5  *     30                 150   0.00046206      1 in 2,164.21
//     5   1  *      1                   1   0.00000308      1 in 324,632
//                                 -------
//                                 324,632  (checks out)
//
// We need sum_k P(k) * m_k = 0.99, i.e. sum_k combinations_k * m_k = 0.99 *
// 324,632 = 321,385.68 "credits". Pick round multipliers for the three common
// tiers and let the jackpot absorb the remainder so the total lands exactly:
//
//     k=2   40,600 x   2  =  81,200      (25.013% of the return)
//     k=3    4,350 x  25  = 108,750      (33.499%)
//     k=4      150 x 500  =  75,000      (23.103%)
//                           -------
//                           264,950
//
//     k=5        1 x m5  = 321,385.68 - 264,950 = 56,435.68   (17.385%)
//
// Check: (81,200 + 108,750 + 75,000 + 56,435.68) / 324,632
//      =  321,385.68 / 324,632
//      =  0.99 exactly.
//
// Matching 0 or 1 pays nothing — that is where the other 86.1% of tickets land.
// `lotteryRtp()` recomputes the whole sum and the dev assertion at the bottom of
// this file fails loudly if anyone edits a multiplier out of balance.
// ---------------------------------------------------------------------------
export const LOTTERY_PAYTABLE: Record<number, number> = {
  0: 0,
  1: 0,
  2: 2,
  3: 25,
  4: 500,
  5: 56435.68,
}

/** Exact integer binomial coefficient for the small n we use here. */
function binomial(n: number, k: number): number {
  if (k < 0 || k > n) return 0
  let result = 1
  for (let i = 0; i < k; i++) result = (result * (n - i)) / (i + 1)
  return Math.round(result)
}

/** C(35,5) = 324,632 — the size of the whole outcome space. */
export const LOTTERY_COMBINATIONS = binomial(LOTTERY_POOL_SIZE, LOTTERY_PICK_COUNT)

/** How many of the 324,632 draws match exactly `k` of the player's numbers. */
export function matchCombinations(k: number): number {
  return (
    binomial(LOTTERY_PICK_COUNT, k) *
    binomial(LOTTERY_POOL_SIZE - LOTTERY_PICK_COUNT, LOTTERY_PICK_COUNT - k)
  )
}

export function matchProbability(k: number): number {
  return matchCombinations(k) / LOTTERY_COMBINATIONS
}

/** Expected return of the paytable. Shown on the fairness page; asserted below. */
export function lotteryRtp(): number {
  let rtp = 0
  for (let k = 0; k <= LOTTERY_PICK_COUNT; k++) rtp += matchProbability(k) * LOTTERY_PAYTABLE[k]
  return rtp
}

export interface LotteryTier {
  matched: number
  multiplier: number
  probability: number
  /** 1-in-N odds, for display. */
  oneIn: number
}

/** The paying tiers, for the UI's prize table. */
export function lotteryTiers(): LotteryTier[] {
  const tiers: LotteryTier[] = []
  for (let k = LOTTERY_PICK_COUNT; k >= 2; k--) {
    tiers.push({
      matched: k,
      multiplier: LOTTERY_PAYTABLE[k],
      probability: matchProbability(k),
      oneIn: LOTTERY_COMBINATIONS / matchCombinations(k),
    })
  }
  return tiers
}

// ---------------------------------------------------------------------------
// Draw derivation
// ---------------------------------------------------------------------------

/**
 * Derive a draw's winning numbers from its committed seed.
 *
 * Pure and deterministic: same seed + index always gives the same five numbers,
 * which is what makes a revealed draw checkable. Fisher-Yates over 35 indices
 * driven by 5 uniform floats from the shared HMAC-SHA256 stream, so no number
 * can repeat; +1 to move off zero-based indices, then sorted for display.
 */
export function lotteryNumbersFromSeed(serverSeed: string, drawIndex: number): number[] {
  const draws = floats(serverSeed, LOTTERY_CLIENT_SEED, drawIndex, LOTTERY_PICK_COUNT)
  return shuffleFromFloats(draws, LOTTERY_POOL_SIZE, LOTTERY_PICK_COUNT)
    .map((index) => index + 1)
    .sort((a, b) => a - b)
}

export function countMatches(picks: number[], winning: number[]): number {
  const drawn = new Set(winning)
  return picks.reduce((total, n) => total + (drawn.has(n) ? 1 : 0), 0)
}

/** Validate a ticket's picks. Returns an error message, or null when valid. */
export function validateLotteryNumbers(numbers: number[]): string | null {
  if (!Array.isArray(numbers) || numbers.length !== LOTTERY_PICK_COUNT) {
    return `Pick exactly ${LOTTERY_PICK_COUNT} numbers`
  }
  for (const n of numbers) {
    if (!Number.isInteger(n) || n < 1 || n > LOTTERY_POOL_SIZE) {
      return `Numbers must be whole numbers from 1 to ${LOTTERY_POOL_SIZE}`
    }
  }
  if (new Set(numbers).size !== numbers.length) return 'Numbers must be distinct'
  return null
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

export interface LotteryDrawView {
  id: string
  drawIndex: number
  status: 'open' | 'drawn'
  /** Epoch ms — formatted on the client, never rendered raw. */
  drawsAt: number
  drawnAt: number | null
  currency: string
  ticketPrice: string
  /** sha256(serverSeed), published while tickets are on sale. */
  hash: string
  /** Revealed only once the draw is made. */
  serverSeed: string | null
  winningNumbers: number[]
  ticketCount: number
}

export interface LotteryTicketView {
  id: string
  drawId: string
  drawIndex: number
  numbers: number[]
  currency: string
  price: string
  matched: number
  multiplier: number
  payout: string
  settled: boolean
  createdAt: number
}

interface DrawRow {
  id: string
  drawIndex: number
  serverSeed: string
  hash: string
  drawsAt: Date
  status: string
  winningNumbers: string
  ticketPrice: bigint
  currency: string
  drawnAt: Date | null
}

function drawView(draw: DrawRow, ticketCount: number): LotteryDrawView {
  const drawn = draw.status === 'drawn'
  return {
    id: draw.id,
    drawIndex: draw.drawIndex,
    status: drawn ? 'drawn' : 'open',
    drawsAt: draw.drawsAt.getTime(),
    drawnAt: draw.drawnAt?.getTime() ?? null,
    currency: draw.currency,
    ticketPrice: fromMinor(draw.ticketPrice, draw.currency),
    hash: draw.hash,
    // Withholding the seed until the draw is what the commitment is worth.
    serverSeed: drawn ? draw.serverSeed : null,
    winningNumbers: drawn ? (JSON.parse(draw.winningNumbers) as number[]) : [],
    ticketCount,
  }
}

function ticketView(
  ticket: {
    id: string
    drawId: string
    numbers: string
    currency: string
    price: bigint
    matched: number
    payout: bigint
    settled: boolean
    createdAt: Date
  },
  drawIndex: number,
): LotteryTicketView {
  return {
    id: ticket.id,
    drawId: ticket.drawId,
    drawIndex,
    numbers: JSON.parse(ticket.numbers) as number[],
    currency: ticket.currency,
    price: fromMinor(ticket.price, ticket.currency),
    matched: ticket.matched,
    multiplier: ticket.settled ? LOTTERY_PAYTABLE[ticket.matched] : 0,
    payout: fromMinor(ticket.payout, ticket.currency),
    settled: ticket.settled,
    createdAt: ticket.createdAt.getTime(),
  }
}

// ---------------------------------------------------------------------------
// Draw lifecycle
// ---------------------------------------------------------------------------

/**
 * Open the next draw, committing to its seed up front.
 *
 * Draws sit on a fixed 10-minute grid off the previous draw so the cadence does
 * not drift with request timing; after downtime the grid is fast-forwarded past
 * `now` rather than opening a draw that is already due.
 */
async function openNextDraw(): Promise<DrawRow> {
  const last = await prisma.lotteryDraw.findFirst({
    orderBy: { drawIndex: 'desc' },
    select: { drawIndex: true, drawsAt: true },
  })
  const drawIndex = (last?.drawIndex ?? -1) + 1

  const now = Date.now()
  let drawsAt = (last ? last.drawsAt.getTime() : now) + LOTTERY_DRAW_INTERVAL_MS
  while (drawsAt <= now) drawsAt += LOTTERY_DRAW_INTERVAL_MS

  const serverSeed = generateServerSeed()
  try {
    return await prisma.lotteryDraw.create({
      data: {
        drawIndex,
        serverSeed,
        hash: hashServerSeed(serverSeed),
        drawsAt: new Date(drawsAt),
        ticketPrice: LOTTERY_TICKET_PRICE,
        currency: DEFAULT_CURRENCY,
      },
    })
  } catch (error) {
    // `drawIndex` is unique, so a racing request already opened this draw.
    const existing = await prisma.lotteryDraw.findUnique({ where: { drawIndex } })
    if (existing) return existing
    throw error
  }
}

/** The draw currently on sale, opening one if the table is empty. */
async function openDrawRow(): Promise<DrawRow> {
  const open = await prisma.lotteryDraw.findFirst({
    where: { status: 'open' },
    orderBy: { drawIndex: 'asc' },
  })
  return open ?? (await openNextDraw())
}

/** The draw currently on sale, as a view. Creates one if none exists. */
export async function currentDraw(): Promise<LotteryDrawView> {
  const draw = await openDrawRow()
  const ticketCount = await prisma.lotteryTicket.count({ where: { drawId: draw.id } })
  return drawView(draw, ticketCount)
}

/** Most recent completed draws, newest first. */
export async function recentDraws(limit = 8): Promise<LotteryDrawView[]> {
  const draws = await prisma.lotteryDraw.findMany({
    where: { status: 'drawn' },
    orderBy: { drawIndex: 'desc' },
    take: limit,
    include: { _count: { select: { tickets: true } } },
  })
  return draws.map((draw) => drawView(draw, draw._count.tickets))
}

/** A player's most recent tickets, newest first. */
export async function userTickets(userId: string, limit = 20): Promise<LotteryTicketView[]> {
  const tickets = await prisma.lotteryTicket.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: { draw: { select: { drawIndex: true } } },
  })
  return tickets.map((ticket) => ticketView(ticket, ticket.draw.drawIndex))
}

// ---------------------------------------------------------------------------
// Buying
// ---------------------------------------------------------------------------

/**
 * Buy one ticket for the draw currently on sale.
 *
 * The stake debit, the turnover tracking and the ticket row all land inside a
 * single transaction, so a ticket is never charged for without being recorded
 * (or recorded without being charged for).
 */
export async function buyTicket(params: {
  userId: string
  currency: string
  numbers: number[]
}): Promise<{ ticket: LotteryTicketView; draw: LotteryDrawView }> {
  const { userId, currency, numbers } = params

  if (!isCurrency(currency)) throw new LotteryError(`Unsupported currency: ${currency}`)
  const invalid = validateLotteryNumbers(numbers)
  if (invalid) throw new LotteryError(invalid)

  // Roll any overdue draw forward first, so a ticket can never be sold into a
  // draw whose seed is about to be revealed.
  await drawIfDue()

  const draw = await openDrawRow()
  if (draw.drawsAt.getTime() <= Date.now()) {
    throw new LotteryError('Ticket sales for this draw have closed')
  }

  const picks = [...numbers].sort((a, b) => a - b)
  // Price is one whole unit of the currency the player is buying in.
  const price = LOTTERY_TICKET_PRICE

  const ticket = await prisma.$transaction(async (tx) => {
    // Re-check inside the transaction: the draw may have been made between the
    // read above and here.
    const stillOpen = await tx.lotteryDraw.findFirst({
      where: { id: draw.id, status: 'open' },
      select: { id: true },
    })
    if (!stillOpen) throw new LotteryError('That draw has already been made')

    await debit(tx, userId, currency, price, 'wager')
    const created = await tx.lotteryTicket.create({
      data: {
        drawId: draw.id,
        userId,
        numbers: JSON.stringify(picks),
        currency,
        price,
      },
    })
    await trackWager(tx, userId, currency, price)
    return created
  })

  const ticketCount = await prisma.lotteryTicket.count({ where: { drawId: draw.id } })
  return {
    ticket: ticketView(ticket, draw.drawIndex),
    draw: drawView(draw, ticketCount),
  }
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

/**
 * One in-flight draw pass per process. Pinned to globalThis rather than module
 * scope because HMR (and per-route module duplication) would otherwise give each
 * copy its own lock — see the same reasoning in events.ts.
 */
interface LotteryLock {
  running?: Promise<void>
}
const globalForLottery = globalThis as unknown as { bcLottery?: LotteryLock }
const lock: LotteryLock = (globalForLottery.bcLottery ??= {})

/**
 * Make any draw whose time has come, then open the next one.
 *
 * There is no cron in this app, so this is called lazily from the lottery GET
 * route and before every ticket purchase. It is safe to call concurrently: the
 * in-process promise collapses parallel callers onto one pass, and the guarded
 * `updateMany` claims below make a second process (or a stale caller) a no-op
 * rather than a double payout.
 */
export async function drawIfDue(): Promise<void> {
  if (lock.running) return lock.running
  const pass = runDuePass().finally(() => {
    if (lock.running === pass) lock.running = undefined
  })
  lock.running = pass
  return pass
}

async function runDuePass(): Promise<void> {
  // A loop, not a single draw: if the process was asleep for half an hour there
  // may be more than one draw waiting to be made.
  for (;;) {
    const due = await prisma.lotteryDraw.findFirst({
      where: { status: 'open', drawsAt: { lte: new Date() } },
      orderBy: { drawIndex: 'asc' },
    })
    if (!due) {
      // Always leave exactly one draw on sale.
      const open = await prisma.lotteryDraw.count({ where: { status: 'open' } })
      if (open === 0) await openNextDraw()
      return
    }
    await settleDraw(due)
  }
}

interface LotteryWin {
  id: string
  username: string
  game: string
  currency: string
  wager: string
  multiplier: number
  payout: string
  profit: string
  won: boolean
  at: number
}

async function settleDraw(draw: DrawRow): Promise<void> {
  const winningNumbers = lotteryNumbersFromSeed(draw.serverSeed, draw.drawIndex)

  // Claim the draw. The `status: 'open'` guard makes this the single point at
  // which a draw transitions, so two racing callers cannot both settle tickets.
  const claimed = await prisma.lotteryDraw.updateMany({
    where: { id: draw.id, status: 'open' },
    data: {
      status: 'drawn',
      drawnAt: new Date(),
      winningNumbers: JSON.stringify(winningNumbers),
    },
  })
  if (claimed.count === 0) return

  const tickets = await prisma.lotteryTicket.findMany({
    where: { drawId: draw.id, settled: false },
    include: { user: { select: { username: true } } },
  })

  const wins: LotteryWin[] = []
  for (const ticket of tickets) {
    const picks = JSON.parse(ticket.numbers) as number[]
    const matched = countMatches(picks, winningNumbers)
    const multiplier = LOTTERY_PAYTABLE[matched] ?? 0
    // Multiplier is 2dp; scale through an integer so no float touches a balance.
    const payout = (ticket.price * BigInt(Math.round(multiplier * 100))) / 100n

    const paid = await prisma.$transaction(async (tx) => {
      const settled = await tx.lotteryTicket.updateMany({
        where: { id: ticket.id, settled: false },
        data: { settled: true, matched, payout },
      })
      if (settled.count === 0) return false
      if (payout > 0n) await credit(tx, ticket.userId, ticket.currency, payout, 'payout', ticket.id)
      return true
    })

    if (!paid || payout <= 0n) continue
    wins.push({
      id: ticket.id,
      username: ticket.user.username,
      game: 'lottery',
      currency: ticket.currency,
      wager: fromMinor(ticket.price, ticket.currency),
      multiplier,
      payout: fromMinor(payout, ticket.currency),
      profit: fromMinor(payout - ticket.price, ticket.currency),
      won: true,
      at: Date.now(),
    })
  }

  // Published after the money has landed, so the ticker never announces a win
  // that a failed transaction rolled back.
  for (const win of wins) publish('bets', win)

  await openNextDraw()
}

if (process.env.NODE_ENV !== 'production') {
  const rtp = lotteryRtp()
  if (Math.abs(rtp - (1 - HOUSE_EDGE)) > 1e-6) {
    throw new Error(`Lottery paytable has RTP ${rtp.toFixed(8)}, expected 0.99`)
  }
}
