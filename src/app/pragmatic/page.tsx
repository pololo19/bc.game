import type { Metadata } from 'next'
import { Crown } from 'lucide-react'
import { PRAGMATIC_GAMES } from '@/lib/pragmatic'
import { PragmaticCard } from '@/components/shared/PragmaticCard'

export const metadata: Metadata = {
  title: 'Pragmatic Play',
}

export default function PragmaticLobbyPage() {
  return (
    <div className="mx-auto w-full max-w-[1430px] px-3 py-5 sm:px-10 sm:py-7">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Crown className="size-5 text-[#FBBF24]" aria-hidden />
            <h1 className="text-xl font-extrabold text-white sm:text-2xl">Pragmatic Play</h1>
          </div>
          <p className="mt-1 text-xs text-[#98A7B5]">
            {PRAGMATIC_GAMES.length} top Pragmatic Play titles — instant HTML5 play.
          </p>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {PRAGMATIC_GAMES.map((game) => (
          <PragmaticCard key={game.slug} game={game} />
        ))}
      </div>
    </div>
  )
}
