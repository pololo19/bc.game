import Link from 'next/link'
import type { ReactElement } from 'react'
import { GameArt, type GameSlug } from '@/components/art/GameArt'
import { cn } from '@/lib/utils'

interface Props {
  /**
   * Narrowed from `string` so a tile can only ever ask for art that exists.
   * The GAMES registry is `as const`, so `{...game}` already satisfies this.
   */
  slug: GameSlug
  name: string
  tagline: string
  accent: string
  edge: string
  className?: string
}

/**
 * How much of the tile the artwork occupies. The copy block is taller than the
 * remaining 30% at lobby widths, so its first line deliberately rides up into
 * the bottom of the art — which is what SCRIM below is for.
 */
const ART_HEIGHT = 'h-[70%]'

/**
 * Bottom-up scrim, painted in the panel token rather than a hardcoded black so
 * the art dissolves into whichever surface the card is sitting on. In dark mode
 * that reads as the dark scrim the tiles were designed for; in light mode the
 * same ramp lands the copy on white instead of stranding near-black text on a
 * saturated illustration.
 */
const SCRIM =
  'linear-gradient(to top,' +
  ' var(--color-panel) 0%,' +
  ' color-mix(in srgb, var(--color-panel) 92%, transparent) 24%,' +
  ' color-mix(in srgb, var(--color-panel) 55%, transparent) 50%,' +
  ' transparent 84%)'

export function GameCard({
  slug,
  name,
  tagline,
  accent,
  edge,
  className,
}: Props): ReactElement {
  return (
    <Link
      href={`/game/${slug}`}
      className={cn(
        'group panel relative flex aspect-[3/4] flex-col justify-end overflow-hidden p-4',
        'transition-transform hover:-translate-y-1',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
        className,
      )}
    >
      {/*
       * Artwork fills the upper portion of the tile, behind the copy.
       * `overflow-hidden` here, not just on the card: the hover zoom would
       * otherwise push un-scrimmed artwork past the bottom of this box and into
       * the first line of the copy.
       */}
      <div
        className={cn('pointer-events-none absolute inset-x-0 top-0 overflow-hidden', ART_HEIGHT)}
        aria-hidden
      >
        <GameArt
          slug={slug}
          className="transition-transform duration-500 ease-out group-hover:scale-[1.06]"
        />
        <div className="absolute inset-0" style={{ background: SCRIM }} />
      </div>

      {/*
       * Hover accent: a bloom from the top edge plus an inset hairline in the
       * game's own colour. Inset — an outer shadow would be clipped by the
       * card's own `overflow-hidden`.
       */}
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: `radial-gradient(120% 78% at 50% 0%, ${accent}33, transparent 68%)`,
          boxShadow: `inset 0 0 0 1px ${accent}59`,
        }}
        aria-hidden
      />

      <div className="relative">
        <p className="text-base font-bold">{name}</p>
        <p className="mt-0.5 text-xs text-muted">{tagline}</p>
        <p className="mt-2 text-[11px] text-faint">{edge} house edge</p>
      </div>
    </Link>
  )
}
