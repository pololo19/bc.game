import Link from 'next/link'
import { GameArt, type GameSlug } from '@/components/art/GameArt'

export function BonanzaGameCard({
  slug,
  name,
  tagline,
}: {
  slug: GameSlug
  name: string
  tagline: string
}) {
  return (
    <Link
      href={`/game/${slug}`}
      title={`${name} — ${tagline}`}
      className="group block w-full max-w-[237px]"
    >
      <div className="rounded-xl border border-white/10 bg-[#1E293B] p-2 transition-transform duration-300 hover:-translate-y-2">
        <div className="aspect-square overflow-hidden rounded-lg bg-[#0C2442]">
          <GameArt slug={slug} className="transition-transform duration-500 group-hover:scale-105" />
        </div>
        <div className="flex items-center justify-center px-1 py-2">
          <span className="truncate text-xs font-medium text-white sm:text-sm">{name}</span>
        </div>
      </div>
    </Link>
  )
}
