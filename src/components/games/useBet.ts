'use client'

import { useCallback, useState } from 'react'
import { useSession } from '@/store/session'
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
  const setBalance = useSession((s) => s.setBalance)
  const [busy, setBusy] = useState(false)

  const bet = useCallback(
    async (payload: Record<string, unknown>): Promise<BetResponse | null> => {
      if (busy) return null
      setBusy(true)
      try {
        const res = await fetch('/api/bet', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? 'Bet failed')
        setBalance(data.currency, data.balance)
        return data as BetResponse
      } catch (err) {
        toast.error((err as Error).message)
        return null
      } finally {
        setBusy(false)
      }
    },
    [busy, setBalance],
  )

  return { bet, busy }
}

/** Shared "last N results" strip shown above every game board. */
export function pushHistory<T>(list: T[], item: T, max = 12): T[] {
  return [item, ...list].slice(0, max)
}
