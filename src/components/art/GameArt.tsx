import type { ReactElement } from 'react'
import { cn } from '@/lib/utils'

export type GameSlug = 'dice' | 'limbo' | 'mines' | 'plinko' | 'wheel' | 'crash' | 'coinflip'

const ACCENT: Record<GameSlug, string> = {
  dice: '#f6c945',
  limbo: '#5b8cff',
  mines: '#43d9a3',
  plinko: '#ff6b9d',
  wheel: '#a479ff',
  crash: '#ff5c5c',
  coinflip: '#FBBF24',
}

const ART: Record<GameSlug, string> = {
  dice: '/img/games/dice.jpg',
  limbo: '/img/games/limbo.jpg',
  mines: '/img/games/mines.jpg',
  plinko: '/img/games/plinko.jpg',
  wheel: '/img/games/wheel.jpg',
  crash: '/img/games/crash.jpg',
  coinflip: '/img/games/coinflip.jpg',
}

/** Hex accent for a game — pair with GameArt for tile glows, borders and gradients. */
export function gameAccent(slug: GameSlug): string {
  return ACCENT[slug]
}

/** Lobby artwork for a game tile. */
export function GameArt({ slug, className }: { slug: GameSlug; className?: string }): ReactElement {
  return (
    <img
      src={ART[slug]}
      alt=""
      className={cn(
        'block h-full w-full object-cover',
        className,
        'scale-[1.12] group-hover:scale-[1.17]',
      )}
    />
  )
}
