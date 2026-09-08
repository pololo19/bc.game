import Link from 'next/link'
import { ShieldCheck, Zap, Coins } from 'lucide-react'
import { GAMES } from '@/lib/games'
import { Badge } from '@/components/ui/Badge'
import { GameBrowser } from '@/components/shared/GameBrowser'
import { HeroCarousel } from '@/components/shared/HeroCarousel'
import { LiveBets } from '@/components/shared/LiveBets'
import { prisma } from '@/lib/db'
import { fromMinor } from '@/lib/currencies'
import { cn } from '@/lib/utils'

export const dynamic = 'force-dynamic'

async function getStats() {
  try {
    const [bets, players, volume] = await Promise.all([
      prisma.bet.count(),
      prisma.user.count(),
      prisma.bet.aggregate({ _sum: { wager: true } }),
    ])
    return { bets, players, volume: fromMinor(volume._sum.wager ?? 0n, 'USDT') }
  } catch {
    // Database not migrated yet — the lobby should still render.
    return { bets: 0, players: 0, volume: '0.00' }
  }
}

export default async function LobbyPage() {
  const stats = await getStats()

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-3 sm:p-5">
      <HeroCarousel />
      <GameBrowser />

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat icon={Zap} label="Bets settled" value={stats.bets.toLocaleString()} />
        <Stat icon={Coins} label="Volume wagered" value={`$${Number(stats.volume).toLocaleString(undefined, { maximumFractionDigits: 0 })}`} />
        <Stat icon={ShieldCheck} label="Players" value={stats.players.toLocaleString()} />
      </section>





      <LiveBets />
    </div>
  )
}

function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string
}) {
  return (
    <div className="panel flex items-center gap-4 p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-elevated text-brand">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted">{label}</p>
        <p className="tabular truncate text-xl font-bold">{value}</p>
      </div>
    </div>
  )
}
