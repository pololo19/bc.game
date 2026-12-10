'use client'

import { useEffect, useState } from 'react'
import { Flame, Timer, Trophy } from 'lucide-react'
import { Avatar } from '@/components/art/Icons'
import { Tabs } from '@/components/ui/Tabs'
import { cn } from '@/lib/utils'

interface Row {
  rank: number
  username: string
  value: string
  bonus?: number
  /**
   * /api/leaderboard serialises the whole VipTier record, so `level` — the
   * index VipBadge keys its metal off — arrives with the row already.
   */
  tier: { level: number; name: string }
}

type Range = 'day' | 'week' | 'all'

const PRIZE_POOLS: Record<Exclude<Range, 'all'>, number> = {
  day: 50_000,
  week: 300_000,
}

const RANK_SHARES = [
  0.3, 0.2, 0.14, 0.1, 0.07,
  0.06, 0.05, 0.035, 0.025, 0.02,
]

function getBonus(range: Range, rank: number, apiBonus?: number): number {
  if (range === 'all') return 0
  if (typeof apiBonus === 'number' && apiBonus > 0) return apiBonus
  const pool = PRIZE_POOLS[range]
  const share = RANK_SHARES[rank - 1] ?? 0
  return Math.round(pool * share)
}

function getSharePct(rank: number): string {
  const share = RANK_SHARES[rank - 1] ?? 0
  return `${+(share * 100).toFixed(1)}%`
}

function formatUsd(amount: number, maxDecimals = 0): string {
  return `$${amount.toLocaleString(undefined, { maximumFractionDigits: maxDecimals })}`
}

function getTimeLeft(range: Range): string {
  if (range === 'all') return 'Ongoing'
  const now = new Date()
  const next = new Date(now)
  if (range === 'day') {
    next.setUTCHours(24, 0, 0, 0)
  } else {
    const day = now.getUTCDay()
    const daysUntilMonday = (8 - day) % 7 || 7
    next.setUTCDate(now.getUTCDate() + daysUntilMonday)
    next.setUTCHours(0, 0, 0, 0)
  }
  const diff = Math.max(0, next.getTime() - now.getTime())
  const days = Math.floor(diff / 86_400_000)
  const hours = Math.floor((diff % 86_400_000) / 3_600_000)
  const mins = Math.floor((diff % 3_600_000) / 60_000)
  const secs = Math.floor((diff % 60_000) / 1_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return days > 0
    ? `${days}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`
    : `${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`
}

const PODIUM_STYLES = {
  1: {
    card: 'border-gold/55 bg-gradient-to-b from-[#2b2210] via-[#121f38] to-[#0b1629] shadow-[0_0_48px_-10px_rgba(246,201,69,0.45)] md:order-2 md:-translate-y-4 md:pb-6',
    topLine: 'from-transparent via-gold to-transparent',
    glow: 'bg-gold/25',
    chip: '/img/tournament/prize-1.png',
    chipSize: 'size-16',
    avatarSize: 104,
    prizeBox: 'border-gold/35 bg-gradient-to-r from-gold/15 via-gold/10 to-amber-500/15',
    prizeText: 'text-gold',
    sharePill: 'bg-gold/20 text-gold border-gold/35',
    title: 'CHAMPION',
  },
  2: {
    card: 'border-violet/45 bg-gradient-to-b from-[#1e1736] via-[#111e35] to-[#0b1629] shadow-[0_0_36px_-12px_rgba(164,121,255,0.35)] md:order-1',
    topLine: 'from-transparent via-violet to-transparent',
    glow: 'bg-violet/20',
    chip: '/img/tournament/prize-2.png',
    chipSize: 'size-14',
    avatarSize: 88,
    prizeBox: 'border-violet/30 bg-gradient-to-r from-violet/15 via-violet/10 to-indigo-500/15',
    prizeText: 'text-violet',
    sharePill: 'bg-violet/20 text-violet border-violet/35',
    title: 'RUNNER UP',
  },
  3: {
    card: 'border-orange/45 bg-gradient-to-b from-[#2a1c12] via-[#111e35] to-[#0b1629] shadow-[0_0_36px_-12px_rgba(255,154,61,0.3)] md:order-3',
    topLine: 'from-transparent via-orange to-transparent',
    glow: 'bg-orange/20',
    chip: '/img/tournament/prize-3.png',
    chipSize: 'size-14',
    avatarSize: 88,
    prizeBox: 'border-orange/30 bg-gradient-to-r from-orange/15 via-orange/10 to-amber-600/15',
    prizeText: 'text-orange',
    sharePill: 'bg-orange/20 text-orange border-orange/35',
    title: '3RD PLACE',
  },
} as const

export default function LeaderboardPage() {
  const [range, setRange] = useState<Range>('day')
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [countdown, setCountdown] = useState(() => getTimeLeft('day'))

  useEffect(() => {
    setCountdown(getTimeLeft(range))
    if (range === 'all') return
    const id = setInterval(() => setCountdown(getTimeLeft(range)), 1000)
    return () => clearInterval(id)
  }, [range])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetch(`/api/leaderboard?range=${range}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setRows(d.rows ?? [])
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [range])

  const hasBonus = range !== 'all'
  const activePool = range === 'day' ? PRIZE_POOLS.day : range === 'week' ? PRIZE_POOLS.week : 0
  const topThree = rows.slice(0, 3)
  const restRows = rows.slice(3, 10)

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      {/* Hero Banner */}
      <section className="panel relative overflow-hidden p-5 sm:p-6">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-brand/15 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-24 -left-16 size-64 rounded-full bg-gold/10 blur-3xl"
        />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-gold/30 bg-gold/10 px-3 py-1 text-xs font-semibold text-gold">
              <Flame className="size-3.5" />
              {range === 'day'
                ? 'Daily Wager Race · Top 10 Paid'
                : range === 'week'
                  ? 'Weekly Wager Race · Top 10 Paid'
                  : 'All-Time Hall of Fame'}
            </div>
            <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight sm:text-3xl">
              <Trophy className="size-7 text-gold" />
              {range === 'day'
                ? '$50,000 Daily Leaderboard'
                : range === 'week'
                  ? '$300,000 Weekly Leaderboard'
                  : 'All-Time Leaderboard'}
            </h1>
            <p className="max-w-xl text-sm text-muted">
              Ranked by total turnover normalised to USD.
              {hasBonus
                ? ` Top 10 players share ${formatUsd(activePool)} in instant ranking bonuses.`
                : ' Lifetime high-rollers ranked by cumulative wager volume.'}
            </p>
          </div>

          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-end">
            <Tabs
              options={[
                { value: 'day', label: 'Daily' },
                { value: 'week', label: 'Weekly' },
                { value: 'all', label: 'All time' },
              ]}
              value={range}
              onChange={setRange}
              className="w-full sm:w-64"
              size="sm"
            />
            {hasBonus && (
              <div className="inline-flex items-center gap-2 rounded-lg border border-line-soft bg-elevated/70 px-3 py-1.5 text-xs text-muted">
                <Timer className="size-3.5 text-brand" />
                <span>Resets in</span>
                <span className="tabular font-semibold text-ink">{countdown}</span>
              </div>
            )}
          </div>
        </div>

        {/* Prize Pool Summary Strip */}
        <div className="relative mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setRange('day')}
            className={cn(
              'group flex items-center justify-between rounded-xl border px-4 py-3 text-left transition',
              range === 'day'
                ? 'border-gold/50 bg-gradient-to-r from-gold/15 via-gold/5 to-transparent shadow-[0_0_24px_-10px_rgba(246,201,69,0.4)]'
                : 'border-line-soft bg-elevated/40 hover:border-line',
            )}
          >
            <div className="flex items-center gap-3">
              <img
                src="/img/gold-coin.png"
                alt="Daily prize pool"
                draggable={false}
                className="size-12 shrink-0 object-contain drop-shadow-[0_0_12px_rgba(246,201,69,0.45)] transition-transform group-hover:scale-105"
              />
              <div>
                <p className="text-xs font-medium text-muted">Daily Ranking Pool</p>
                <p className="tabular text-xl font-extrabold tracking-tight text-ink">$50,000</p>
              </div>
            </div>
            <span className="rounded-lg border border-gold/30 bg-gold/10 px-2.5 py-1 text-xs font-bold text-gold">
              #1 wins $15,000
            </span>
          </button>

          <button
            type="button"
            onClick={() => setRange('week')}
            className={cn(
              'group flex items-center justify-between rounded-xl border px-4 py-3 text-left transition',
              range === 'week'
                ? 'border-brand/50 bg-gradient-to-r from-brand/15 via-brand/5 to-transparent shadow-[0_0_24px_-10px_rgba(0,186,230,0.4)]'
                : 'border-line-soft bg-elevated/40 hover:border-line',
            )}
          >
            <div className="flex items-center gap-3">
              <img
                src="/img/bg-levelup.png"
                alt="Weekly prize pool"
                draggable={false}
                className="size-12 shrink-0 object-contain drop-shadow-[0_0_12px_rgba(0,186,230,0.4)] transition-transform group-hover:scale-105"
              />
              <div>
                <p className="text-xs font-medium text-muted">Weekly Ranking Pool</p>
                <p className="tabular text-xl font-extrabold tracking-tight text-ink">$300,000</p>
              </div>
            </div>
            <span className="rounded-lg border border-brand/30 bg-brand/10 px-2.5 py-1 text-xs font-bold text-brand">
              #1 wins $90,000
            </span>
          </button>
        </div>
      </section>

      {/* Top 3 Championship Podium */}
      {loading ? (
        <div className="grid grid-cols-1 gap-5 pt-8 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="panel h-64 animate-pulse rounded-2xl bg-elevated/60" />
          ))}
        </div>
      ) : topThree.length > 0 ? (
        <section className="grid grid-cols-1 items-end gap-5 pt-8 md:grid-cols-3">
          {topThree.map((row) => {
            const style = PODIUM_STYLES[row.rank as 1 | 2 | 3]
            const bonus = getBonus(range, row.rank, row.bonus)
            return (
              <div
                key={row.username}
                className={cn(
                  'group relative flex flex-col items-center rounded-2xl border px-5 pb-5 pt-10 text-center transition duration-200 hover:-translate-y-1',
                  style.card,
                )}
              >
                {/* Top metallic highlight line */}
                <div
                  aria-hidden
                  className={cn(
                    'pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r',
                    style.topLine,
                  )}
                />

                {/* Floating Casino Rank Chip */}
                <div className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2">
                  <img
                    src={style.chip}
                    alt={`Rank ${row.rank}`}
                    draggable={false}
                    className={cn(
                      'object-contain drop-shadow-[0_6px_16px_rgba(0,0,0,0.65)] transition-transform duration-200 group-hover:scale-110',
                      style.chipSize,
                    )}
                  />
                </div>

                {/* Spotlight Glow behind Avatar */}
                <div className="relative mb-2 mt-1 flex items-center justify-center">
                  <div
                    aria-hidden
                    className={cn(
                      'pointer-events-none absolute size-24 rounded-full blur-2xl',
                      style.glow,
                    )}
                  />
                  <Avatar
                    name={row.username}
                    vipLevel={row.tier.level}
                    size={style.avatarSize}
                    className="relative z-10 drop-shadow-[0_8px_18px_rgba(0,0,0,0.55)]"
                  />
                </div>

                {/* Rank Title + Player Name */}
                <span className="text-[10px] font-bold tracking-[0.18em] text-faint">
                  {style.title}
                </span>
                <p className="mt-0.5 max-w-full truncate text-lg font-extrabold tracking-tight text-ink">
                  {row.username}
                </p>

                {/* Bonus Reward Showcase */}
                {hasBonus && (
                  <div
                    className={cn(
                      'mt-3.5 flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5',
                      style.prizeBox,
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <img
                        src="/img/gold-coin.png"
                        alt="Bonus"
                        draggable={false}
                        className="size-7 shrink-0 object-contain"
                      />
                      <div className="text-left">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                          Prize Bonus
                        </p>
                        <p className={cn('tabular text-lg font-black leading-tight', style.prizeText)}>
                          +{formatUsd(bonus)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={cn(
                        'rounded-md border px-2 py-0.5 text-[11px] font-bold',
                        style.sharePill,
                      )}
                    >
                      {getSharePct(row.rank)}
                    </span>
                  </div>
                )}

                {/* Wagered Stat Row */}
                <div className="mt-2.5 flex w-full items-center justify-between rounded-xl border border-line-soft/60 bg-canvas/55 px-3.5 py-2 text-xs">
                  <span className="font-medium text-faint">Total Wagered</span>
                  <span className="tabular font-bold text-ink">
                    {formatUsd(Number(row.value), 2)}
                  </span>
                </div>
              </div>
            )
          })}
        </section>
      ) : null}

      {/* Rankings Table */}
      <div className="panel overflow-hidden">
        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-11 animate-pulse rounded-lg bg-elevated" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-faint">
            No wagers in this window yet.
          </p>
        ) : restRows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line-soft bg-elevated/40 text-left text-xs uppercase tracking-wider text-faint">
                  <th className="w-16 px-4 py-3 font-semibold">#</th>
                  <th className="px-4 py-3 font-semibold">Player</th>
                  <th className="px-4 py-3 text-right font-semibold">Wagered</th>
                  {hasBonus && (
                    <th className="px-4 py-3 text-right font-semibold">Ranking Bonus</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {restRows.map((row) => {
                  const bonus = getBonus(range, row.rank, row.bonus)
                  return (
                    <tr
                      key={row.username}
                      className="border-b border-line-soft/60 transition-colors last:border-0 hover:bg-elevated/35"
                    >
                      <td className="tabular px-4 py-3.5 font-bold text-muted">
                        #{row.rank}
                      </td>
                      <td className="px-4 py-3.5 font-medium">
                        <span className="flex items-center gap-2.5">
                          <Avatar name={row.username} vipLevel={row.tier.level} size={40} />
                          <span className="truncate text-ink">{row.username}</span>
                        </span>
                      </td>
                      <td className="tabular px-4 py-3.5 text-right font-medium text-ink">
                        {formatUsd(Number(row.value), 2)}
                      </td>
                      {hasBonus && (
                        <td className="tabular px-4 py-3.5 text-right">
                          {bonus > 0 ? (
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-gold/25 bg-gold/10 px-2.5 py-1 text-xs font-bold text-gold">
                              +{formatUsd(bonus)}
                              <span className="font-normal text-gold/70">
                                ({getSharePct(row.rank)})
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs text-faint">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </div>
  )
}
