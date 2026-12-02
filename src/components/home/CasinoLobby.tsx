import { GAMES } from '@/lib/games'
import { LiveBets } from '@/components/shared/LiveBets'
import { BannerSlider } from './BannerSlider'
import { BonanzaGameCard } from './BonanzaGameCard'

export function CasinoLobby() {
  return (
    <div className="mx-auto w-full max-w-[1430px] space-y-8 px-3 py-4 sm:px-10">
      <BannerSlider />
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white sm:text-2xl">Casino</h1>
          <p className="mt-1 text-sm text-[#98A7B5]">Originals · 1% house edge</p>
        </div>
        <span className="text-xs text-[#98A7B5]">{GAMES.length} games</span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {GAMES.map((game) => (
          <BonanzaGameCard key={game.slug} slug={game.slug} name={game.name} tagline={game.tagline} />
        ))}
      </div>
      <LiveBets appearance="race" />
    </div>
  )
}
