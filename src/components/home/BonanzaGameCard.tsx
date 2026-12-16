import Link from 'next/link'
import { Play } from 'lucide-react'
import { GameArt, gameAccent, type GameSlug } from '@/components/art/GameArt'

export function BonanzaGameCard({
  slug,
  name,
  tagline,
}: {
  slug: GameSlug
  name: string
  tagline: string
}) {
  const accent = gameAccent(slug)

  return (
    <Link
      href={`/game/${slug}`}
      title={`${name} — ${tagline}`}
      aria-label={name}
      className="group relative block aspect-[3/4] w-full max-w-[237px] overflow-hidden rounded-2xl border border-white/10 bg-panel shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-all duration-300 hover:-translate-y-1.5 hover:border-white/20"
    >
      <div className="absolute inset-0">
        <GameArt
          slug={slug}
          className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-105"
        />
      </div>

      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          boxShadow: `inset 0 0 0 1.5px ${accent}99`,
          background: `radial-gradient(90% 60% at 50% 0%, ${accent}30, transparent 70%)`,
        }}
        aria-hidden
      />

      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-3 pt-10 opacity-90 transition-opacity duration-300 group-hover:opacity-100">
        <p className="truncate text-sm font-bold text-white">{name}</p>
        <p className="truncate text-[10px] text-white/60">{tagline}</p>
      </div>

      <span
        className="absolute left-1/2 top-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold text-[#06110a] opacity-0 shadow-lg transition-all duration-300 group-hover:opacity-100 group-hover:scale-100 scale-90"
        style={{ background: accent, boxShadow: `0 10px 28px ${accent}66` }}
      >
        <Play className="size-3.5 fill-current" aria-hidden />
        Play
      </span>
    </Link>
  )
}
