'use client'

import dynamic from 'next/dynamic'
import type { GameSlug } from '@/lib/games'
import { useSession } from '@/store/session'

function BoardFallback() {
  return <div className="h-[32rem] animate-pulse rounded-xl bg-[#1E293B]" aria-hidden />
}

// Client-only. Server-rendering the board made every first click wait on that
// game's compile before the route could change.
const boards = {
  dice: dynamic(() => import('./DiceGame').then((module) => module.DiceGame), { ssr: false, loading: BoardFallback }),
  limbo: dynamic(() => import('./LimboGame').then((module) => module.LimboGame), { ssr: false, loading: BoardFallback }),
  mines: dynamic(() => import('./MinesGame').then((module) => module.MinesGame), { ssr: false, loading: BoardFallback }),
  plinko: dynamic(() => import('./PlinkoGame').then((module) => module.PlinkoGame), { ssr: false, loading: BoardFallback }),
  wheel: dynamic(() => import('./WheelGame').then((module) => module.WheelGame), { ssr: false, loading: BoardFallback }),
  crash: dynamic(() => import('./CrashGame').then((module) => module.CrashGame), { ssr: false, loading: BoardFallback }),
  coinflip: dynamic(() => import('./CoinflipGame').then((module) => module.CoinflipGame), { ssr: false, loading: BoardFallback }),
} satisfies Record<GameSlug, React.ComponentType>

export function GameBoard({ slug }: { slug: GameSlug }) {
  const loading = useSession((session) => session.loading)
  const Board = boards[slug]

  return (
    <div inert={loading} aria-busy={loading}>
      <Board />
    </div>
  )
}
