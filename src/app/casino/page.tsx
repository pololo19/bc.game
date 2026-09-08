import type { Metadata } from 'next'
import { GAMES } from '@/lib/games'
import { GameBrowser } from '@/components/shared/GameBrowser'
import { HeroCarousel } from '@/components/shared/HeroCarousel'
import { LiveBets } from '@/components/shared/LiveBets'

export const metadata: Metadata = { title: 'Casino' }

export default function CasinoPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-6 p-3 sm:p-5">
      <HeroCarousel />

      <GameBrowser />

      <LiveBets />
    </div>
  )
}
