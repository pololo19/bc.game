'use client'

import { useEffect, useState } from 'react'
import { CoinIcon } from '@/components/art/Icons'
import { cn, formatMultiplier } from '@/lib/utils'

interface FeedBet {
  id: string
  username: string
  game: string
  currency: string
  wager: string
  multiplier: number
  payout: string
  profit: string
  won: boolean
  at: number
}

const GAME_LABEL: Record<string, string> = {
  dice: 'Dice',
  limbo: 'Limbo',
  mines: 'Mines',
  plinko: 'Plinko',
  wheel: 'Wheel',
  crash: 'Crash',
  trenball: 'Trenball',
}

export function LiveBets({
  limit = 12,
  appearance = 'panel',
}: {
  limit?: number
  /** `race` is the Bonanza lobby table. `panel` is the table on a game page. */
  appearance?: 'panel' | 'race'
}) {
  const [bets, setBets] = useState<FeedBet[]>([])

  useEffect(() => {
    const source = new EventSource('/api/feed')
    source.addEventListener('init', (e) => {
      setBets((JSON.parse((e as MessageEvent).data) as FeedBet[]).reverse().slice(0, limit))
    })
    source.addEventListener('bet', (e) => {
      const bet = JSON.parse((e as MessageEvent).data) as FeedBet
      setBets((prev) => [bet, ...prev].slice(0, limit))
    })
    // EventSource reconnects on its own; nothing to do but close on unmount.
    return () => source.close()
  }, [limit])

  const race = appearance === 'race'

  return (
    <section className={race ? 'w-full' : 'panel overflow-hidden'}>
      <header className={race ? 'mb-4 flex items-center gap-2' : 'flex items-center gap-2 border-b border-line-soft px-4 py-3'}>
        {!race && <span className="size-2 animate-pulse rounded-full bg-brand" aria-hidden />}
        <h2 className={race ? 'text-base font-semibold text-white sm:text-xl' : 'text-sm font-semibold'}>
          {race ? 'Latest bet & Race' : 'Live Bets'}
        </h2>
      </header>

      <div className={race ? 'overflow-x-auto rounded-xl bg-[#0C2442]' : 'overflow-x-auto'}>
        <table className="w-full text-sm">
          <thead>
            <tr className={race ? 'text-left text-xs font-semibold text-[#0DFDE4]' : 'text-left text-xs text-faint'}>
              <th className="px-4 py-2 font-medium">Game</th>
              <th className="px-4 py-2 font-medium">Player</th>
              <th className="px-4 py-2 text-right font-medium">Wager</th>
              <th className="px-4 py-2 text-right font-medium">Multiplier</th>
              <th className="px-4 py-2 text-right font-medium">Payout</th>
            </tr>
          </thead>
          <tbody>
            {bets.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-xs text-faint">
                  Waiting for the first bet…
                </td>
              </tr>
            )}
            {bets.map((bet) => {
              const big =
                bet.won && (bet.multiplier >= 10 || Number.parseFloat(bet.profit) >= 250)
              return (
              <tr
                key={bet.id}
                className={cn(
                  race ? 'border-t border-[#1C3452] hover:bg-[#1C3452]/60' : 'animate-rise border-t border-line-soft/60 hover:bg-elevated/40',
                  big && 'bg-gold/[0.06]',
                )}
              >
                <td className="px-4 py-2.5 text-muted">{GAME_LABEL[bet.game] ?? bet.game}</td>
                <td className={race ? 'max-w-32 truncate px-4 py-2.5 text-white' : 'max-w-32 truncate px-4 py-2.5'}>{bet.username}</td>
                <td className="tabular px-4 py-2.5 text-right text-muted">
                  {/* The coin mark replaces the text symbol; the row height is unchanged. */}
                  <span className="inline-flex items-center justify-end gap-1.5">
                    {bet.wager}
                    <CoinIcon code={bet.currency} className="size-4" />
                    <span className="sr-only">{bet.currency}</span>
                  </span>
                </td>
                <td
                  className={cn(
                    'tabular px-4 py-2.5 text-right font-medium',
                    big ? 'text-amber-200' : bet.won ? 'text-brand' : 'text-faint',
                  )}
                >
                  {formatMultiplier(bet.multiplier)}
                </td>
                <td
                  className={cn(
                    'tabular px-4 py-2.5 text-right font-medium',
                    big ? 'text-amber-200' : bet.won ? 'text-brand' : 'text-faint',
                  )}
                >
                  {bet.won ? `+${bet.profit}` : bet.profit}
                </td>
              </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
