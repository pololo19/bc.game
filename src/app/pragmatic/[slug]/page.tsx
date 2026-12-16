import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { ChevronRight } from 'lucide-react'
import { PRAGMATIC_GAMES, getPragmaticGame } from '@/lib/pragmatic'
import { PragmaticPlayer } from '@/components/games/PragmaticPlayer'
import { PragmaticCard } from '@/components/shared/PragmaticCard'

export function generateStaticParams() {
  return PRAGMATIC_GAMES.map((g) => ({ slug: g.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const game = getPragmaticGame(slug)
  return { title: game ? `${game.name} · Pragmatic Play` : 'Pragmatic Play' }
}

export default async function PragmaticGamePage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const game = getPragmaticGame(slug)
  if (!game) notFound()

  const others = PRAGMATIC_GAMES.filter((g) => g.slug !== game.slug).slice(0, 5)

  return (
    <div className="mx-auto w-full max-w-[1430px] px-3 py-4 sm:px-10 sm:py-6">
      <div className="mb-4 flex items-center justify-between gap-3 text-sm">
        <nav className="flex min-w-0 items-center gap-1.5 text-[#98A7B5]">
          <Link href="/pragmatic" className="shrink-0 hover:text-white">
            Pragmatic Play
          </Link>
          <ChevronRight className="size-3.5 shrink-0" />
          <h1 className="truncate font-semibold text-white">{game.name}</h1>
        </nav>
        <p className="hidden text-[#98A7B5] sm:block">
          {game.rtp} RTP · Max Win {game.maxWin}
        </p>
      </div>

      <PragmaticPlayer game={game} />

      <section className="mt-8">
        <h2 className="mb-4 text-base font-semibold text-white sm:text-lg">More Pragmatic Play</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {others.map((other) => (
            <PragmaticCard key={other.slug} game={other} />
          ))}
        </div>
      </section>
    </div>
  )
}
