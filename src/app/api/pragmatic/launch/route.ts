import { createHash } from 'crypto'
import { z } from 'zod'
import { currentUser } from '@/lib/auth'
import { getPragmaticGame, pragmaticDemoUrl } from '@/lib/pragmatic'
import { createPragmaticSession } from '@/lib/pragmatic-wallet'
import { DEFAULT_CURRENCY } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

const schema = z.object({
  slug: z.string(),
  currency: z.string().optional(),
})

/**
 * Launches a Pragmatic Play game session.
 * When PRAGMATIC_API_URL, PRAGMATIC_PROVIDER_ID, and PRAGMATIC_SECRET_KEY are set
 * in `.env`, requests a real-money Seamless Wallet launch URL from Pragmatic Play.
 * Otherwise falls back to the official Pragmatic Play HTML5 demo URL.
 */
export async function POST(req: Request) {
  try {
    const body = schema.parse(await req.json())
    const game = getPragmaticGame(body.slug)
    if (!game) return json({ error: 'Unknown Pragmatic Play game' }, { status: 404 })

    const user = await currentUser()
    const currency = body.currency ?? DEFAULT_CURRENCY

    const apiUrl = process.env.PRAGMATIC_API_URL
    const providerId = process.env.PRAGMATIC_PROVIDER_ID
    const secretKey = process.env.PRAGMATIC_SECRET_KEY

    if (user && apiUrl && providerId && secretKey) {
      const session = createPragmaticSession({
        userId: user.id,
        username: user.username,
        currency,
        gameSymbol: game.symbol,
      })

      const params: Record<string, string> = {
        secureLogin: providerId,
        symbol: game.symbol,
        language: 'en',
        currency,
        token: session.token,
        externalPlayerId: user.id,
        playMode: 'REAL',
      }

      const payload =
        Object.keys(params)
          .sort()
          .map((k) => `${k}=${params[k]}`)
          .join('&') + secretKey
      params.hash = createHash('md5').update(payload).digest('hex')

      const res = await fetch(`${apiUrl.replace(/\/$/, '')}/game/url/`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(params).toString(),
      })

      if (res.ok) {
        const data = (await res.json()) as { gameURL?: string; error?: string }
        if (data.gameURL) {
          return json({ url: data.gameURL, mode: 'real', token: session.token })
        }
      }
    }

    return json({ url: pragmaticDemoUrl(game.symbol), mode: 'demo' })
  } catch (error) {
    return fail(error)
  }
}
