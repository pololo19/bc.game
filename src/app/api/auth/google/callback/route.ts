import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { loginWithGoogle } from '@/lib/auth'
import { createSession } from '@/lib/session'
import {
  googleClientId,
  googleClientSecret,
  googleProfileFromCode,
  googleRedirectUri,
  requestOrigin,
} from '@/lib/google-oauth'

const STATE_COOKIE = 'bc_google_oauth'

export async function GET(req: Request) {
  const origin = requestOrigin(req)
  const fail = (message: string) => {
    const to = new URL('/', origin)
    to.searchParams.set('authError', message)
    return NextResponse.redirect(to)
  }

  const url = new URL(req.url)
  const error = url.searchParams.get('error')
  if (error) return fail(error === 'access_denied' ? 'Google sign-in was cancelled' : 'Google sign-in failed')

  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const clientId = googleClientId()
  const clientSecret = googleClientSecret()
  if (!code || !state || !clientId || !clientSecret) return fail('Google sign-in failed')

  const store = await cookies()
  const raw = store.get(STATE_COOKIE)?.value
  store.delete(STATE_COOKIE)
  let saved: { state: string; referral?: string } | null = null
  try {
    saved = raw ? (JSON.parse(raw) as { state: string; referral?: string }) : null
  } catch {
    saved = null
  }
  if (!saved || saved.state !== state) return fail('Google sign-in expired. Try again.')

  try {
    const profile = await googleProfileFromCode({
      code,
      redirectUri: googleRedirectUri(origin),
      clientId,
      clientSecret,
    })
    const user = await loginWithGoogle({
      email: profile.email,
      emailVerified: profile.emailVerified,
      name: profile.name,
      picture: profile.picture,
      referralCode: saved.referral || null,
    })
    await createSession({ userId: user.id, username: user.username })
    const to = new URL('/', origin)
    if (user.created) to.searchParams.set('authWelcome', '1')
    return NextResponse.redirect(to)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Google sign-in failed'
    return fail(message)
  }
}
