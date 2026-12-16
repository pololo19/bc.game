'use client'

import { useCallback, useRef, useState } from 'react'
import { usdToStake } from '@/lib/currencies'
import { holdWager } from '@/store/session'
import { toast } from '@/store/toast'

export interface BetResponse {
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

/**
 * Posts a bet and keeps the header balance in sync. Serialised: a second call
 * while one is in flight is dropped, so a held-down key can't double-spend.
 */
export function useBet() {
  const inFlight = useRef(false)
  const [busy, setBusy] = useState(false)

  const bet = useCallback(
    async (payload: Record<string, unknown> & { currency: string; wager: string }, revealMs = 0): Promise<BetResponse | null> => {
      if (inFlight.current) return null
      inFlight.current = true
      setBusy(true)
      // UI stakes are USD; settle and debit in the selected coin.
      const nativeWager = usdToStake(payload.wager, payload.currency)
      const settleBalance = holdWager(payload.currency, nativeWager)
      try {
        const res = await fetch('/api/bet', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...payload, wager: nativeWager }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? 'Bet failed')
        settleBalance(data.balance, data.payout, revealMs)
        return data as BetResponse
      } catch (err) {
        settleBalance()
        toast.error((err as Error).message)
        return null
      } finally {
        inFlight.current = false
        setBusy(false)
      }
    },
    [],
  )

  return { bet, busy }
}

/** Shared "last N results" strip shown above every game board. */
export function pushHistory<T>(list: T[], item: T, max = 12): T[] {
  return [item, ...list].slice(0, max)
}
