import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { ChevronRight } from 'lucide-react'
import { GAMES, isGameSlug } from '@/lib/games'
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

  return (
    <div className="bz-game mx-auto w-full max-w-[1430px] px-3 py-4 sm:px-10 sm:py-6">
      <div className="mb-4 flex items-center justify-between gap-3 text-sm">
        <nav className="flex min-w-0 items-center gap-1.5 text-[#98A7B5]">
          <Link href="/casino" className="shrink-0 hover:text-white">
            Casino
          </Link>
          <ChevronRight className="size-3.5 shrink-0" />
          <h1 className="truncate font-semibold text-white">{game.name}</h1>
        </nav>
        <p className="hidden text-[#98A7B5] sm:block">
          {game.tagline} · {game.edge} house edge
        </p>
      </div>

      <Board />

      <div className="mt-4 flex items-center justify-between rounded-xl bg-[#1E293B] px-4 py-2.5 text-[#98A7B5]">
        <span className="text-xs">{game.edge} house edge · provably fair</span>
        <Link href="/fairness" className="rounded-md px-2 py-1.5 text-xs hover:bg-white/10 hover:text-white">
          Fairness
        </Link>
      </div>

      <div className="mt-8">
        <LiveBets appearance="race" limit={10} />
      </div>
    </div>
  )
}
