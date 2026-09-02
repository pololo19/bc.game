import type { Metadata } from 'next'
import { GAMES } from '@/lib/games'
import { GameCard } from '@/components/shared/GameCard'
import { LiveBets } from '@/components/shared/LiveBets'

export const metadata: Metadata = { title: 'Casino' }

export default function CasinoPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-8 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold">Casino</h1>
        <p className="mt-1 text-sm text-muted">
          House originals — every one provably fair at a 1% edge.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {GAMES.map((game) => (
          <GameCard key={game.slug} {...game} />
        ))}
      </div>

      <LiveBets />
    </div>
  )
}
