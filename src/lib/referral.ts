import 'server-only'
import { randomBytes } from 'crypto'
import type { Prisma } from '@prisma/client'
import { prisma } from './db'
import { credit } from './wallet'
import { DEFAULT_CURRENCY, UNIT, fromMinor } from './currencies'

type Tx = Prisma.TransactionClient

/** Demo play-money amounts credited when a referral signup succeeds. */
export const REFERRAL_REFERRER_BONUS = 50n * UNIT // USDT
export const REFERRAL_REFEREE_BONUS = 25n * UNIT // USDT
export const REFERRAL_CURRENCY = DEFAULT_CURRENCY

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateReferralCode(length = 8): string {
  const bytes = randomBytes(length)
  let out = ''
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length]
  }
  return out
}

/** Ensure the user has a unique referral code; creates one if missing. */
export async function ensureReferralCode(userId: string): Promise<string> {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { referralCode: true },
  })
  if (existing?.referralCode) return existing.referralCode

  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generateReferralCode()
    try {
      await prisma.user.update({
        where: { id: userId },
        data: { referralCode: code },
      })
      return code
    } catch {
      // Unique collision — try again.
    }
  }
  throw new Error('Could not allocate a referral code')
}

export async function findReferrerByCode(code: string) {
  const normalized = code.trim().toUpperCase()
  if (!normalized) return null
  return prisma.user.findFirst({
    where: { referralCode: normalized },
    select: { id: true, username: true, referralCode: true },
  })
}

/**
 * Link a new user to their referrer and credit both parties.
 * Must run inside the same signup transaction as user creation.
 */
export async function applyReferralSignup(
  tx: Tx,
  input: { refereeId: string; referrerId: string },
): Promise<{ referrerBonus: string; refereeBonus: string; currency: string } | null> {
  if (input.refereeId === input.referrerId) return null

  const referrer = await tx.user.findUnique({
    where: { id: input.referrerId },
    select: { id: true },
  })
  if (!referrer) return null

  await tx.user.update({
    where: { id: input.refereeId },
    data: { referredById: input.referrerId },
  })

  await credit(
    tx,
    input.referrerId,
    REFERRAL_CURRENCY,
    REFERRAL_REFERRER_BONUS,
    'bonus',
    `referral:${input.refereeId}`,
  )
  await credit(
    tx,
    input.refereeId,
    REFERRAL_CURRENCY,
    REFERRAL_REFEREE_BONUS,
    'bonus',
    `referral-welcome:${input.referrerId}`,
  )

  await tx.referralReward.create({
    data: {
      referrerId: input.referrerId,
      refereeId: input.refereeId,
      currency: REFERRAL_CURRENCY,
      referrerBonus: REFERRAL_REFERRER_BONUS,
      refereeBonus: REFERRAL_REFEREE_BONUS,
    },
  })

  return {
    currency: REFERRAL_CURRENCY,
    referrerBonus: fromMinor(REFERRAL_REFERRER_BONUS, REFERRAL_CURRENCY),
    refereeBonus: fromMinor(REFERRAL_REFEREE_BONUS, REFERRAL_CURRENCY),
  }
}
