import Link from 'next/link'
import { ShieldCheck, Zap, Coins, Goal, TrendingUp, Ticket } from 'lucide-react'
import { GAMES } from '@/lib/games'
import { Badge } from '@/components/ui/Badge'
import { GameCard } from '@/components/shared/GameCard'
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
    <div className="mx-auto max-w-7xl space-y-8 p-4 sm:p-6">
      <HeroCarousel />

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat icon={Zap} label="Bets settled" value={stats.bets.toLocaleString()} />
        <Stat icon={Coins} label="Volume wagered" value={`$${Number(stats.volume).toLocaleString(undefined, { maximumFractionDigits: 0 })}`} />
        <Stat icon={ShieldCheck} label="Players" value={stats.players.toLocaleString()} />
      </section>

      <section>
        <h2 className="mb-4 text-lg font-bold">Categories</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {CATEGORIES.map((category) => (
            <CategoryTile key={category.href} {...category} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-lg font-bold">Originals</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {GAMES.map((game) => (
            <GameCard key={game.slug} {...game} />
          ))}
        </div>
      </section>

      <LiveBets />
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Categories                                                                 */
/* -------------------------------------------------------------------------- */

interface Category {
  href: string
  name: string
  tagline: string
  /** Hue for the wash and hover hairline — the same idiom as GAMES' `accent`. */
  accent: string
  icon: React.ComponentType<{ className?: string }>
  badge?: string
}

/** The three non-Originals verticals. Mirrors the sidebar's expandable sections. */
const CATEGORIES: Category[] = [
  {
    href: '/sports',
    name: 'Sports',
    tagline: 'Singles and accumulators',
    accent: '#3ba0ff',
    icon: Goal,
  },
  {
    href: '/predictions',
    name: 'Predictions',
    tagline: 'Call the next candle',
    accent: '#43d9a3',
    icon: TrendingUp,
    badge: 'New',
  },
  {
    href: '/lottery',
    name: 'Lottery',
    tagline: 'Five numbers, one draw',
    accent: '#f6c945',
    icon: Ticket,
  },
]

/**
 * A GameCard in landscape: same panel, hover lift and accent hairline, but a
 * fixed short height instead of `aspect-[3/4]`, and an icon badge in place of
 * the full illustration — these tiles sit in a 3-up row, not a 6-up grid.
 *
 * The accent rides in as 8-digit hex (colour + alpha suffix), so the wash lands
 * over whatever `--color-panel` currently is and works unchanged in both themes.
 */
function CategoryTile({ href, name, tagline, accent, icon: Icon, badge }: Category) {
  return (
    <Link
      href={href}
      className={cn(
        'group panel relative flex h-24 items-center overflow-hidden p-4 sm:h-28',
        'transition-transform hover:-translate-y-1',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
      )}
    >
      {/* Resting wash: keeps the three tiles distinguishable at a glance. */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: `radial-gradient(120% 130% at 100% 0%, ${accent}24, transparent 68%)` }}
        aria-hidden
      />
      {/* Hover accent, inset so the card's own overflow-hidden cannot clip it. */}
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: `radial-gradient(120% 130% at 100% 0%, ${accent}3d, transparent 68%)`,
          boxShadow: `inset 0 0 0 1px ${accent}59`,
        }}
        aria-hidden
      />

      <div className="relative flex min-w-0 items-center gap-3.5">
        <span
          className="grid size-11 shrink-0 place-items-center rounded-xl"
          style={{ background: `${accent}1f`, color: accent }}
        >
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-base font-bold">
            <span className="truncate">{name}</span>
            {badge && <Badge>{badge}</Badge>}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted">{tagline}</p>
        </div>
      </div>
    </Link>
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
