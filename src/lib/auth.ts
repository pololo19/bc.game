import 'server-only'
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'crypto'
import { promisify } from 'util'
import { prisma } from './db'
import { readSession } from './session'
import { generateClientSeed, generateServerSeed, hashServerSeed } from './provably-fair'
import { CURRENCIES, DEFAULT_CURRENCY, UNIT } from './currencies'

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

/** Same, but throws — for routes that must be authenticated. */
export async function requireUser(): Promise<AuthedUser> {
  const user = await currentUser()
  if (!user) throw new AuthError('You must be signed in')
  return user
}

export class AuthError extends Error {
  status = 401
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
}): Promise<AuthedUser> {
  const passwordHash = await hashPassword(input.password)
  const serverSeed = generateServerSeed()

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        username: input.username,
        email: input.email.toLowerCase(),
        passwordHash,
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

    return user
  })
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
