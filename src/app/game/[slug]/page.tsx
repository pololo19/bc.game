import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { GAMES, isGameSlug } from '@/lib/games'
import { cn } from '@/lib/utils'
import { GameArt } from '@/components/art/GameArt'
import { LiveBets } from '@/components/shared/LiveBets'
import { DiceGame } from '@/components/games/DiceGame'
import { LimboGame } from '@/components/games/LimboGame'
import { MinesGame } from '@/components/games/MinesGame'
import { PlinkoGame } from '@/components/games/PlinkoGame'
import { WheelGame } from '@/components/games/WheelGame'
import { CrashGame } from '@/components/games/CrashGame'

export function generateStaticParams() {
  return GAMES.map((game) => ({ slug: game.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const game = GAMES.find((g) => g.slug === slug)
  return { title: game?.name ?? 'Game' }
}

const BOARDS = {
  dice: DiceGame,
  limbo: LimboGame,
  mines: MinesGame,
  plinko: PlinkoGame,
  wheel: WheelGame,
  crash: CrashGame,
} as const

export default async function GamePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!isGameSlug(slug)) notFound()

  const game = GAMES.find((g) => g.slug === slug)!
  const Board = BOARDS[slug]

  /**
   * Crash runs without the title block: its own board already carries a header —
   * the round number and that round's published hash — and BC.Game's crash page
   * has nothing above the chart either. The heading itself stays in the document
   * for assistive tech and for search, just not on screen.
   */
  const bare = slug === 'crash'

  return (
    /*
     * Crash skips the title header (see `bare` above), so the page's usual
     * `p-4 sm:p-6` top padding was pure dead air between the sticky header and
     * the board — nothing there to justify the same breathing room a titled
     * page needs. Trimmed to a hairline for `bare` only; the other three sides
     * stay put, and every other game keeps the full padding under its title.
     */
    <div className={cn('mx-auto max-w-7xl space-y-6 p-4 sm:p-6', bare && 'pt-2 sm:pt-3')}>
      {!bare && (
        <header className="flex items-center gap-3">
          <span
            className="block size-12 shrink-0 overflow-hidden rounded-xl border border-line-soft"
            aria-hidden
          >
            <GameArt slug={slug} />
          </span>
          <div>
            <h1 className="text-xl font-bold">{game.name}</h1>
            <p className="text-xs text-muted">
              {game.tagline} · {game.edge} house edge
            </p>
          </div>
        </header>
      )}

      {/* Wrapped so the visually hidden heading does not take a `space-y` gap
          of its own above the board. */}
      <div>
        {bare && <h1 className="sr-only">{game.name}</h1>}
        <Board />
      </div>

      <LiveBets limit={8} />
    </div>
  )
}
