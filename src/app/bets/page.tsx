'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useSession } from '@/store/session'
import { cn, formatMultiplier, timeAgo } from '@/lib/utils'

interface BetRow {
  id: string
  game: string
  currency: string
  wager: string
  payout: string
  profit: string
  multiplier: number
  won: boolean
  nonce: number
  createdAt: string
  serverSeed: string | null
}

export default function BetsPage() {
  const { user, openAuth } = useSession()
  const [bets, setBets] = useState<BetRow[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(
    async (from?: string) => {
      if (!user) return
      setLoading(true)
      try {
        const url = from ? `/api/bets?cursor=${from}` : '/api/bets'
        const res = await fetch(url)
        const data = await res.json()
        setBets((prev) => (from ? [...prev, ...data.bets] : data.bets))
        setCursor(data.nextCursor)
      } finally {
        setLoading(false)
      }
    },
    [user],
  )

  useEffect(() => {
    void load()
  }, [load])

  if (!user) {
    return (
      <div className="mx-auto max-w-md p-10 text-center">
        <p className="mb-4 text-sm text-muted">Sign in to see your bet history.</p>
        <Button onClick={() => openAuth('login')}>Sign in</Button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold">My Bets</h1>
        <p className="mt-1 text-sm text-muted">
          Rotate your seeds on the Provably Fair page to reveal the server seed and verify any of
          these.
        </p>
      </header>

      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line-soft text-left text-xs text-faint">
                <th className="px-4 py-3 font-medium">Game</th>
                <th className="px-4 py-3 font-medium">Time</th>
                <th className="px-4 py-3 text-right font-medium">Nonce</th>
                <th className="px-4 py-3 text-right font-medium">Wager</th>
                <th className="px-4 py-3 text-right font-medium">Multiplier</th>
                <th className="px-4 py-3 text-right font-medium">Profit</th>
                <th className="px-4 py-3 text-right font-medium">Verify</th>
              </tr>
            </thead>
            <tbody>
              {bets.length === 0 && !loading && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-faint">
                    No bets yet.
                  </td>
                </tr>
              )}
              {bets.map((bet) => (
                <tr key={bet.id} className="border-b border-line-soft/60 last:border-0">
                  <td className="px-4 py-2.5 capitalize">{bet.game}</td>
                  <td className="px-4 py-2.5 text-xs text-faint">{timeAgo(bet.createdAt)}</td>
                  <td className="tabular px-4 py-2.5 text-right text-muted">{bet.nonce}</td>
                  <td className="tabular px-4 py-2.5 text-right text-muted">
                    {bet.wager} {bet.currency}
                  </td>
                  <td
                    className={cn(
                      'tabular px-4 py-2.5 text-right',
                      bet.won ? 'text-brand' : 'text-faint',
                    )}
                  >
                    {formatMultiplier(bet.multiplier)}
                  </td>
                  <td
                    className={cn(
                      'tabular px-4 py-2.5 text-right font-medium',
                      bet.won ? 'text-brand' : 'text-faint',
                    )}
                  >
                    {bet.won ? `+${bet.profit}` : bet.profit}
                  </td>
                  <td className="px-4 py-2.5 text-right text-xs">
                    {bet.serverSeed ? (
                      <span className="text-brand">revealed</span>
                    ) : (
                      <span className="text-faint">seed active</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {cursor && (
        <div className="text-center">
          <Button variant="secondary" onClick={() => load(cursor)} loading={loading}>
            Load more
          </Button>
        </div>
      )}
    </div>
  )
}
