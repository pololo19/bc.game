import Link from 'next/link'
import type { ReactElement } from 'react'
import { GameArt, type GameSlug } from '@/components/art/GameArt'
import { cn } from '@/lib/utils'

interface Props {
  slug: GameSlug
  name: string
  tagline: string
  accent: string
  edge: string
  className?: string
}

export function GameCard({
  slug,
  name,
  tagline,
  accent,
  className,
}: Props): ReactElement {
  return (
    <Link
      href={`/game/${slug}`}
      title={`${name} — ${tagline}`}
      aria-label={name}
      className={cn(
        'group relative flex aspect-[3/4] flex-col justify-end overflow-hidden rounded-2xl border border-white/10 bg-[#0C2442] shadow-[0_10px_28px_rgba(0,0,0,0.35)]',
        'transition-all duration-300 hover:-translate-y-1.5 hover:border-white/25',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
        className,
      )}
    >
      {/* Full-bleed poster artwork */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <GameArt
          slug={slug}
          className="h-full w-full transition-transform duration-500 ease-out"
        />
      </div>

      {/* Hover glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: `radial-gradient(90% 60% at 50% 0%, ${accent}30, transparent 70%)`,
          boxShadow: `inset 0 0 0 1.5px ${accent}99`,
        }}
        aria-hidden
      />
    </Link>
  )
}
