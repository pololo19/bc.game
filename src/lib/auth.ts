import 'server-only'
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'crypto'
import { promisify } from 'util'
import { prisma } from './db'
import { readSession } from './session'
import { generateClientSeed, generateServerSeed, hashServerSeed } from './provably-fair'
import { CURRENCIES, DEFAULT_CURRENCY, UNIT } from './currencies'
import { applyReferralSignup, generateReferralCode } from './referral'

const scrypt = promisify(scryptCb) as (p: string, s: Buffer, k: number) => Promise<Buffer>

const KEY_LENGTH = 64

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const derived = await scrypt(password, salt, KEY_LENGTH)
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, hashHex] = stored.split('$')
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false
  const derived = await scrypt(password, Buffer.from(saltHex, 'hex'), KEY_LENGTH)
  const expected = Buffer.from(hashHex, 'hex')
  if (expected.length !== derived.length) return false
  return timingSafeEqual(derived, expected)
}

export interface AuthedUser {
  id: string
  username: string
  email: string
  avatar: string | null
  role: string
  wagered: bigint
  createdAt: Date
}

/** Current user, or null. Safe to call from any server component or route handler. */
export async function currentUser(): Promise<AuthedUser | null> {
  const session = await readSession()
  if (!session) return null
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, username: true, email: true, avatar: true, role: true, wagered: true, createdAt: true },
  })
  return user
}

export const ADMIN_EMAIL = 'judyf3426@gmail.com'

export function isAdminUser(user: Pick<AuthedUser, 'email'> | null | undefined): boolean {
  return user?.email.toLowerCase() === ADMIN_EMAIL
}

/** Same, but throws — for routes that must be authenticated. */
export async function requireUser(): Promise<AuthedUser> {
  const user = await currentUser()
  if (!user) throw new AuthError('You must be signed in')
  return user
}

/** Throws 401 if not signed in, 403 if not the admin account. */
export async function requireAdmin(): Promise<AuthedUser> {
  const user = await requireUser()
  if (!isAdminUser(user)) throw new ForbiddenError('Admin access required')
  return user
}

export class AuthError extends Error {
  status = 401
}

export class ForbiddenError extends Error {
  status = 403
}

/**
 * Create a user with the full starting state: a balance row per currency, an
 * active provably-fair seed pair, and a demo bankroll so the account is playable
 * immediately.
 */
export async function createUser(input: {
  username: string
  email: string
  password: string
  /** Optional invite code from a friend's referral link. */
  referralCode?: string | null
}): Promise<AuthedUser & { referralBonus?: { currency: string; amount: string } | null }> {
  const passwordHash = await hashPassword(input.password)
  const serverSeed = generateServerSeed()
  const referralCode = generateReferralCode()

  let referrerId: string | null = null
  if (input.referralCode?.trim()) {
    const referrer = await prisma.user.findFirst({
      where: { referralCode: input.referralCode.trim().toUpperCase() },
      select: { id: true },
    })
    referrerId = referrer?.id ?? null
  }

  // Aiven round-trips are slow enough that the default 5s interactive
  // transaction window expires mid-create; keep hashing outside and give the
  // write enough room to finish.
  return prisma.$transaction(
    async (tx) => {
      const user = await tx.user.create({
        data: {
          username: input.username,
          email: input.email.toLowerCase(),
          avatar: '/img/avatar-1.png',
          passwordHash,
          referralCode,
          balances: {
            create: CURRENCIES.map((c) => ({
              currency: c.code,
              // Demo credits: everyone starts with a playable bankroll.
              amount: c.code === DEFAULT_CURRENCY ? 1000n * UNIT : 0n,
            })),
          },
          seeds: {
            create: {
              serverSeed,
              serverSeedHash: hashServerSeed(serverSeed),
              clientSeed: generateClientSeed(),
              active: true,
            },
          },
        },
        select: { id: true, username: true, email: true, avatar: true, role: true, wagered: true, createdAt: true },
      })

      await tx.transaction.create({
        data: {
          userId: user.id,
          currency: DEFAULT_CURRENCY,
          amount: 1000n * UNIT,
          type: 'bonus',
          balanceAfter: 1000n * UNIT,
        },
      })

      let referralBonus: { currency: string; amount: string } | null = null
      if (referrerId && referrerId !== user.id) {
        const rewarded = await applyReferralSignup(tx, {
          refereeId: user.id,
          referrerId,
        })
        if (rewarded) {
          referralBonus = { currency: rewarded.currency, amount: rewarded.refereeBonus }
        }
      }

      return { ...user, referralBonus }
    },
    { timeout: 20_000, maxWait: 10_000 },
  )
}

function usernameFromGoogle(email: string, name?: string | null): string {
  const raw = (name?.split(/\s+/)[0] || email.split('@')[0] || 'player')
    .replace(/[^a-zA-Z0-9_]/g, '')
    .slice(0, 16)
  const base = raw.length >= 3 ? raw : `user${raw}`
  return base.slice(0, 20)
}

/**
 * Sign in (or create) from a Google profile whose email Google has verified.
 * Existing emails reuse the account so password users can also use Google.
 */
export async function loginWithGoogle(profile: {
  email: string
  emailVerified?: boolean
  name?: string | null
  picture?: string | null
  referralCode?: string | null
}): Promise<AuthedUser & { created: boolean; referralBonus?: { currency: string; amount: string } | null }> {
  if (!profile.emailVerified) throw new AuthError('Google did not verify this email')
  const email = profile.email.toLowerCase()

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true, username: true, email: true, avatar: true, role: true, wagered: true, createdAt: true },
  })
  if (existing) {
    if (!existing.avatar && profile.picture) {
      await prisma.user.update({ where: { id: existing.id }, data: { avatar: profile.picture } })
      return { ...existing, avatar: profile.picture, created: false, referralBonus: null }
    }
    return { ...existing, created: false, referralBonus: null }
  }

  let username = usernameFromGoogle(email, profile.name)
  for (let i = 0; i < 8; i++) {
    const taken = await prisma.user.findUnique({ where: { username }, select: { id: true } })
    if (!taken) break
    const suffix = String(Math.floor(1000 + Math.random() * 9000))
    username = `${usernameFromGoogle(email, profile.name).slice(0, 16)}${suffix}`.slice(0, 20)
  }

  const created = await createUser({
    username,
    email,
    password: randomBytes(32).toString('hex'),
    referralCode: profile.referralCode,
  })
  if (profile.picture) {
    await prisma.user.update({ where: { id: created.id }, data: { avatar: profile.picture } })
  }
  return {
    ...created,
    avatar: profile.picture ?? created.avatar,
    created: true,
    referralBonus: created.referralBonus ?? null,
  }
}

export async function authenticate(identifier: string, password: string) {
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: identifier.toLowerCase() }, { username: identifier }],
    },
  })
  // Always run a hash comparison so a missing user and a wrong password take the
  // same amount of time.
  const stored = user?.passwordHash ?? 'scrypt$00$00'
  const ok = await verifyPassword(password, stored)
  if (!user || !ok) return null
  return user
}
