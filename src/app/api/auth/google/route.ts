import { z } from 'zod'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { loginWithGoogle } from '@/lib/auth'
import { createSession } from '@/lib/session'
import { json, fail } from '@/lib/api'
import {
  googleAuthorizeUrl,
  googleClientId,
  googleClientSecret,
  googleProfileFromAccessToken,
  googleRedirectUri,
  requestOrigin,
} from '@/lib/google-oauth'

const STATE_COOKIE = 'bc_google_oauth'
const POST_SCHEMA = z.object({
  accessToken: z.string().min(10),
  referralCode: z.string().trim().max(16).optional(),
})

/** Popup / GIS: exchange a Google access token for a site session. */
export async function POST(req: Request) {
  try {
    const { accessToken, referralCode } = POST_SCHEMA.parse(await req.json())
    const profile = await googleProfileFromAccessToken(accessToken)
    const user = await loginWithGoogle({
      email: profile.email,
      emailVerified: profile.emailVerified,
      name: profile.name,
      picture: profile.picture,
      referralCode: referralCode || null,
    })
    await createSession({ userId: user.id, username: user.username })
    return json({
      user: { id: user.id, username: user.username, email: user.email },
      created: user.created,
      referralBonus: user.referralBonus ?? null,
    })
  } catch (error) {
    return fail(error)
  }
}

/** Full-page redirect when the GIS popup cannot run. */
export async function GET(req: Request) {
  const origin = requestOrigin(req)
  const clientId = googleClientId()
  const secret = googleClientSecret()
  if (!clientId || !secret) {
    const to = new URL('/', origin)
    to.searchParams.set('authError', 'Google sign-in is not configured')
    return NextResponse.redirect(to)
  }

  const incoming = new URL(req.url)
  const mode = incoming.searchParams.get('mode') === 'register' ? 'register' : 'login'
  const referral = incoming.searchParams.get('referral')?.trim() ?? ''
  const state = randomBytes(24).toString('hex')
  const store = await cookies()
  store.set(STATE_COOKIE, JSON.stringify({ state, mode, referral }), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600,
  })

  return NextResponse.redirect(
    googleAuthorizeUrl({
      clientId,
      redirectUri: googleRedirectUri(origin),
      state,
    }),
  )
}
