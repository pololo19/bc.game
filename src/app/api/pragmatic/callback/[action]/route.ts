import { NextResponse } from 'next/server'
import {
  getCashFloat,
  getPragmaticSession,
  processPragmaticBet,
  processPragmaticRefund,
  processPragmaticResult,
  verifyPragmaticHash,
} from '@/lib/pragmatic-wallet'
import { DEFAULT_CURRENCY } from '@/lib/currencies'

export const dynamic = 'force-dynamic'

async function readParams(req: Request): Promise<Record<string, string>> {
  const contentType = req.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    const out: Record<string, string> = {}
    for (const [k, v] of Object.entries(body)) {
      if (v !== undefined && v !== null) out[k] = String(v)
    }
    return out
  }
  const text = await req.text()
  const sp = new URLSearchParams(text)
  const out: Record<string, string> = {}
  sp.forEach((v, k) => {
    out[k] = v
  })
  return out
}

/**
 * Pragmatic Play Seamless Wallet Webhook Handler.
 * Supports: authenticate, balance, bet, result, bonusWin, jackpotWin, endRound, refund.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ action: string }> },
) {
  const { action } = await context.params
  const params = await readParams(req)

  if (!verifyPragmaticHash(params)) {
    return NextResponse.json({ error: 5, description: 'Invalid hash' })
  }

  const session = params.token ? getPragmaticSession(params.token) : undefined
  const userId = session?.userId ?? params.userId
  const currency = session?.currency ?? params.currency ?? DEFAULT_CURRENCY

  if (!userId) {
    return NextResponse.json({ error: 4, description: 'Invalid or expired player session' })
  }

  switch (action) {
    case 'authenticate': {
      const cash = await getCashFloat(userId, currency)
      return NextResponse.json({
        userId,
        currency,
        cash,
        bonus: 0,
        error: 0,
        description: 'Success',
      })
    }

    case 'balance': {
      const cash = await getCashFloat(userId, currency)
      return NextResponse.json({
        currency,
        cash,
        bonus: 0,
        error: 0,
        description: 'Success',
      })
    }

    case 'bet': {
      const res = await processPragmaticBet({
        userId,
        currency,
        amount: params.amount ?? '0',
        reference: params.reference ?? `${userId}-${Date.now()}`,
        roundId: params.roundId,
        gameId: params.gameId,
      })
      return NextResponse.json(res)
    }

    case 'result':
    case 'bonusWin':
    case 'jackpotWin': {
      const res = await processPragmaticResult({
        userId,
        currency,
        amount: params.amount ?? '0',
        reference: params.reference ?? `${userId}-${Date.now()}`,
        roundId: params.roundId,
        gameId: params.gameId,
      })
      return NextResponse.json(res)
    }

    case 'refund': {
      const res = await processPragmaticRefund({
        userId,
        currency,
        amount: params.amount ?? '0',
        reference: params.reference ?? `${userId}-${Date.now()}`,
      })
      return NextResponse.json(res)
    }

    case 'endRound': {
      const cash = await getCashFloat(userId, currency)
      return NextResponse.json({
        cash,
        bonus: 0,
        error: 0,
        description: 'Success',
      })
    }

    default:
      return NextResponse.json({ error: 7, description: `Unsupported action: ${action}` })
  }
}
