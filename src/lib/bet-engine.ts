import 'server-only'
import { prisma } from './db'
import { credit, debit, trackWager, InvalidAmount } from './wallet'
import { publish } from './events'
import { HOUSE_EDGE } from './provably-fair'
import { tierFor } from './vip'
import { UNIT, fromMinor, getCurrency, isCurrency } from './currencies'
import { floats } from './provably-fair'
import { diceFromFloats, validateDice, type DiceInput } from './games/dice'
import { limboFromFloats, validateLimbo, type LimboInput } from './games/limbo'
import { plinkoFromFloats, validatePlinko, type PlinkoInput } from './games/plinko'
import { wheelFromFloats, validateWheel, type WheelInput } from './games/wheel'

export const MIN_WAGER = UNIT / 10_000n // 0.0001
export const MAX_PAYOUT_MULTIPLIER = 1_000_000

/** The instant-settle games. Mines and Crash are stateful and handled separately. */
export type InstantGame = 'dice' | 'limbo' | 'plinko' | 'wheel'

export type InstantInput =
  | { game: 'dice'; input: DiceInput }
  | { game: 'limbo'; input: LimboInput }
  | { game: 'plinko'; input: PlinkoInput }
  | { game: 'wheel'; input: WheelInput }

export interface BetResult {
  betId: string
  game: string
  won: boolean
  multiplier: number
  wager: string
  payout: string
  profit: string
  currency: string
  balance: string
  nonce: number
  serverSeedHash: string
  clientSeed: string
  outcome: Record<string, unknown>
}

export class BetError extends Error {
  status = 400
}

function validate(spec: InstantInput): string | null {
  switch (spec.game) {
    case 'dice':
      return validateDice(spec.input)
    case 'limbo':
      return validateLimbo(spec.input)
    case 'plinko':
      return validatePlinko(spec.input)
    case 'wheel':
      return validateWheel(spec.input)
  }
}

/** How many uniform floats each game consumes from the byte stream. */
function floatsNeeded(spec: InstantInput): number {
  return spec.game === 'plinko' ? spec.input.rows : 1
}

function resolve(spec: InstantInput, serverSeed: string, clientSeed: string, nonce: number) {
  const draws = floats(serverSeed, clientSeed, nonce, floatsNeeded(spec))
  switch (spec.game) {
    case 'dice': {
      const o = diceFromFloats(draws, spec.input)
      return { won: o.won, multiplier: o.won ? o.multiplier : 0, outcome: { ...o, ...spec.input } }
    }
    case 'limbo': {
      const o = limboFromFloats(draws, spec.input)
      return { won: o.won, multiplier: o.won ? o.multiplier : 0, outcome: { ...o, ...spec.input } }
    }
    case 'plinko': {
      const o = plinkoFromFloats(draws, spec.input)
      return { won: o.multiplier >= 1, multiplier: o.multiplier, outcome: { ...o, ...spec.input } }
    }
    case 'wheel': {
      const o = wheelFromFloats(draws, spec.input)
      return { won: o.multiplier >= 1, multiplier: o.multiplier, outcome: { ...o, ...spec.input } }
    }
  }
}

/**
 * Place and settle one bet.
 *
 * Everything that touches money happens inside a single database transaction:
 * nonce increment, wager debit, payout credit, bet record, turnover, rakeback.
 * If any step throws, none of it lands — a bet is never half-recorded.
 */
export async function placeBet(params: {
  userId: string
  username: string
  currency: string
  wager: bigint
  spec: InstantInput
}): Promise<BetResult> {
  const { userId, username, currency, wager, spec } = params

  if (!isCurrency(currency)) throw new BetError(`Unsupported currency: ${currency}`)
  if (wager < MIN_WAGER) throw new BetError(`Minimum wager is ${fromMinor(MIN_WAGER, currency)} ${currency}`)

  const invalid = validate(spec)
  if (invalid) throw new BetError(invalid)

  const result = await prisma.$transaction(
    async (tx) => {
      // Atomically claim the next nonce for this seed pair.
      const seed = await tx.seed.findFirst({ where: { userId, active: true } })
      if (!seed) throw new BetError('No active seed pair — rotate your seeds and try again')

      const claimed = await tx.seed.update({
        where: { id: seed.id },
        data: { nonce: { increment: 1 } },
        select: { nonce: true, serverSeed: true, serverSeedHash: true, clientSeed: true },
      })
      const nonce = claimed.nonce

      const { won, multiplier, outcome } = resolve(spec, claimed.serverSeed, claimed.clientSeed, nonce)
      if (multiplier > MAX_PAYOUT_MULTIPLIER) throw new BetError('Payout exceeds table maximum')

      await debit(tx, userId, currency, wager, 'wager')

      // Multiplier is 2dp; scale through an integer to avoid float drift on payout.
      const payout = (wager * BigInt(Math.round(multiplier * 100))) / 100n
      if (payout > 0n) await credit(tx, userId, currency, payout, 'payout')

      const bet = await tx.bet.create({
        data: {
          userId,
          game: spec.game,
          currency,
          wager,
          payout,
          multiplier,
          profit: payout - wager,
          won,
          seedId: seed.id,
          nonce,
          state: JSON.stringify(outcome),
        },
      })

      await trackWager(tx, userId, currency, wager)

      // Rakeback: a share of the edge taken on this bet, credited immediately.
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { wagered: true } })
      const tier = tierFor(user.wagered)
      let rakeback = 0n
      if (tier.rakeback > 0) {
        rakeback = (wager * BigInt(Math.round(HOUSE_EDGE * tier.rakeback * 1e6))) / 1_000_000n
        if (rakeback > 0n) {
          await credit(tx, userId, currency, rakeback, 'rakeback', bet.id)
          await tx.user.update({ where: { id: userId }, data: { rakebackPaid: { increment: rakeback } } })
        }
      }

      const balance = await tx.balance.findUniqueOrThrow({
        where: { userId_currency: { userId, currency } },
        select: { amount: true },
      })

      return {
        betId: bet.id,
        won,
        multiplier,
        payout,
        profit: payout - wager,
        nonce,
        balance: balance.amount,
        serverSeedHash: claimed.serverSeedHash,
        clientSeed: claimed.clientSeed,
        outcome,
      }
    },
    { timeout: 20_000, maxWait: 10_000 },
  )

  publish('bets', {
    id: result.betId,
    username,
    game: spec.game,
    currency,
    wager: fromMinor(wager, currency),
    multiplier: result.multiplier,
    payout: fromMinor(result.payout, currency),
    profit: fromMinor(result.profit, currency),
    won: result.won,
    at: Date.now(),
  })

  return {
    betId: result.betId,
    game: spec.game,
    won: result.won,
    multiplier: result.multiplier,
    wager: fromMinor(wager, currency),
    payout: fromMinor(result.payout, currency),
    profit: fromMinor(result.profit, currency),
    currency,
    balance: fromMinor(result.balance, currency),
    nonce: result.nonce,
    serverSeedHash: result.serverSeedHash,
    clientSeed: result.clientSeed,
    outcome: result.outcome as Record<string, unknown>,
  }
}

export { InvalidAmount, getCurrency }
