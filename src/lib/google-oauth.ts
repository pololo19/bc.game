import 'server-only'
import { AuthError } from './auth'

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo'
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'

export function googleClientId(): string | null {
  const id = process.env.GOOGLE_CLIENT_ID ?? process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID
  return id?.trim() ? id.trim() : null
}

export function googleClientSecret(): string | null {
  const secret = process.env.GOOGLE_CLIENT_SECRET
  return secret?.trim() ? secret.trim() : null
}

export function requestOrigin(req: Request): string {
  const env = process.env.AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL
  if (env?.trim()) return env.trim().replace(/\/$/, '')
  const url = new URL(req.url)
  const forwarded = req.headers.get('x-forwarded-proto')
  const proto = (forwarded ?? url.protocol.replace(':', '')).split(',')[0]?.trim() || 'https'
  const host = (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? url.host)
    .split(',')[0]
    ?.trim()
  return `${proto}://${host}`
}

export function googleRedirectUri(origin: string): string {
  return `${origin}/api/auth/google/callback`
}

export function googleAuthorizeUrl(params: { clientId: string; redirectUri: string; state: string }): string {
  const url = new URL(AUTH_URL)
  url.searchParams.set('client_id', params.clientId)
  url.searchParams.set('redirect_uri', params.redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', 'openid email profile')
  url.searchParams.set('state', params.state)
  url.searchParams.set('prompt', 'select_account')
  url.searchParams.set('access_type', 'online')
  return url.toString()
}

export interface GoogleProfile {
  email: string
  emailVerified: boolean
  name: string | null
  picture: string | null
}

export async function googleProfileFromAccessToken(accessToken: string): Promise<GoogleProfile> {
  const res = await fetch(USERINFO_URL, {
    headers: { authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  })
  if (!res.ok) throw new AuthError('Google could not confirm this account')
  return parseUserInfo(await res.json())
}

export async function googleProfileFromCode(params: {
  code: string
  redirectUri: string
  clientId: string
  clientSecret: string
}): Promise<GoogleProfile> {
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: 'authorization_code',
  })
  const tokenRes = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
  })
  const token = (await tokenRes.json()) as { access_token?: string; error?: string }
  if (!tokenRes.ok || !token.access_token) {
    throw new AuthError('Google sign-in expired. Try again.')
  }
  return googleProfileFromAccessToken(token.access_token)
}

function parseUserInfo(data: {
  email?: string
  email_verified?: boolean | string
  name?: string
  picture?: string
}): GoogleProfile {
  if (!data.email) throw new AuthError('Google did not share an email address')
  return {
    email: data.email,
    emailVerified: data.email_verified === true || data.email_verified === 'true',
    name: data.name ?? null,
    picture: data.picture ?? null,
  }
}
