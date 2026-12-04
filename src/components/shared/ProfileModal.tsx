'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  BarChart3,
  Copy,
  Dice5,
  Medal,
  Pencil,
  X,
} from 'lucide-react'
import { GameArt, type GameSlug } from '@/components/art/GameArt'
import { avatarFor } from '@/lib/avatar'
import { isGameSlug } from '@/lib/games'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'
import { toast } from '@/store/toast'

type View = 'overview' | 'stats'

interface ProfileStats {
  totalWins: number
  totalBets: number
  totalWagered: string
  topGames: { slug: string; name: string; wagered: string; bets: number }[]
  medals: number
  joinedAt: string
}

const EMPTY: ProfileStats = {
  totalWins: 0,
  totalBets: 0,
  totalWagered: '$0.00',
  topGames: [],
  medals: 0,
  joinedAt: new Date().toISOString(),
}

export function ProfileModal() {
  const { user, profileOpen, closeProfile } = useSession()
  const [view, setView] = useState<View>('overview')
  const [stats, setStats] = useState<ProfileStats>(EMPTY)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!profileOpen) return
    setView('overview')
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeProfile()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [profileOpen, closeProfile])

  useEffect(() => {
    if (!profileOpen || !user) return
    let cancelled = false
    setLoading(true)
    void fetch('/api/profile/stats')
      .then(async (res) => {
        if (!res.ok) return
        const data = (await res.json()) as ProfileStats
        if (!cancelled) setStats(data)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [profileOpen, user])

  if (!profileOpen || !user) return null

  async function copyId() {
    try {
      await navigator.clipboard.writeText(user!.id)
      toast.success('User ID copied')
    } catch {
      toast.error('Could not copy ID')
    }
  }

  const joined = new Date(stats.joinedAt || user.createdAt).toLocaleDateString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
  })

  return (
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-[#000000aa]" onClick={closeProfile} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="My Profile"
        className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[min(92dvh,720px)] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-white/10 bg-[#1a232e] shadow-2xl sm:inset-y-auto sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl"
      >
        <header className="relative flex shrink-0 items-center justify-center border-b border-white/8 px-4 py-3.5">
          {view === 'stats' ? (
            <button
              type="button"
              onClick={() => setView('overview')}
              aria-label="Back"
              className="absolute left-3 grid size-8 place-items-center rounded-full text-[#98A7B5] hover:bg-white/5 hover:text-white"
            >
              <ArrowLeft className="size-4" />
            </button>
          ) : null}
          <h2 className="text-base font-bold text-white">
            {view === 'stats' ? 'Statistics' : 'My Profile'}
          </h2>
          <button
            type="button"
            onClick={closeProfile}
            aria-label="Close"
            className="absolute right-3 grid size-8 place-items-center rounded-full text-[#98A7B5] hover:bg-white/5 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
          {view === 'overview' ? (
            <Overview
              username={user.username}
              userId={user.id}
              avatar={avatarFor(user.username, user.avatar)}
              tierName={user.vip.tier.name}
              tierColor={user.vip.tier.color}
              stats={stats}
              loading={loading}
              onCopyId={copyId}
              onOpenStats={() => setView('stats')}
              onClose={closeProfile}
            />
          ) : (
            <StatsDetail stats={stats} joined={joined} loading={loading} />
          )}
        </div>
      </div>
    </div>
  )
}

function Overview({
  username,
  userId,
  avatar,
  tierName,
  tierColor,
  stats,
  loading,
  onCopyId,
  onOpenStats,
  onClose,
}: {
  username: string
  userId: string
  avatar: string
  tierName: string
  tierColor: string
  stats: ProfileStats
  loading: boolean
  onCopyId: () => void
  onOpenStats: () => void
  onClose: () => void
}) {
  const openWithdraw = useSession((s) => s.openWithdraw)

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center text-center">
        <div className="relative">
          <img
            src={avatar}
            alt=""
            className="size-[88px] rounded-full object-cover"
            style={{ boxShadow: `inset 0 0 0 3px ${tierColor}` }}
          />
          <span
            className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full px-2 py-0.5 text-[10px] font-bold text-black"
            style={{ background: tierColor }}
          >
            {tierName}
          </span>
        </div>
        <p className="mt-4 text-xl font-bold text-white">{username}</p>
        <button
          type="button"
          onClick={onCopyId}
          className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#98A7B5] hover:text-white"
        >
          User ID: {shortId(userId)}
          <Copy className="size-3 opacity-70" aria-hidden />
        </button>
        <div className="mt-3 flex items-center gap-3">
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#283548] px-2.5 py-1 text-xs text-[#98A7B5]">
            <span aria-hidden>♥</span> 0
          </span>
          <Link
            href="/wallet"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg bg-[#283548] text-[#98A7B5] hover:text-white"
            aria-label="Edit wallet"
          >
            <Pencil className="size-3.5" />
          </Link>
        </div>
      </div>

      <section className="rounded-xl bg-[#243041] p-3.5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Medal className="size-4 text-[#f6c945]" aria-hidden />
            Medals {stats.medals}
          </h3>
          <span className="text-xs font-semibold text-[#24ee89]">Details ›</span>
        </div>
        <div className="flex gap-2 overflow-hidden">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="aspect-square w-12 shrink-0 rounded-lg bg-[#1a232e]/70 opacity-40 ring-1 ring-white/5"
              style={{
                clipPath: 'polygon(25% 6%, 75% 6%, 100% 50%, 75% 94%, 25% 94%, 0 50%)',
              }}
              aria-hidden
            />
          ))}
        </div>
      </section>

      <section className="rounded-xl bg-[#243041] p-3.5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <BarChart3 className="size-4 text-[#00bae6]" aria-hidden />
            Statistics
          </h3>
          <button
            type="button"
            onClick={onOpenStats}
            className="text-xs font-semibold text-[#24ee89] hover:underline"
          >
            Details ›
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <StatTile
            label="Total Wins"
            value={loading ? '—' : String(stats.totalWins)}
            icon={<Dice5 className="size-4 text-[#98A7B5]" />}
          />
          <StatTile
            label="Total Bet Counts"
            value={loading ? '—' : String(stats.totalBets)}
            icon={<span className="text-sm leading-none">◎</span>}
          />
          <StatTile
            label="Total Wagered"
            value={loading ? '—' : stats.totalWagered}
            icon={<span className="text-sm leading-none">$</span>}
            className="col-span-2"
          />
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2 pt-1">
        <Link
          href="/wallet"
          onClick={onClose}
          className="bz-play grid h-11 place-items-center rounded-xl text-sm font-semibold text-white hover:opacity-90"
        >
          Wallet
        </Link>
        <button
          type="button"
          onClick={() => {
            onClose()
            openWithdraw()
          }}
          className="grid h-11 place-items-center rounded-xl border border-brand/40 bg-brand/15 text-sm font-semibold text-brand hover:bg-brand/25 hover:text-white"
        >
          Withdraw
        </button>
      </div>
    </div>
  )
}

function StatsDetail({
  stats,
  joined,
  loading,
}: {
  stats: ProfileStats
  joined: string
  loading: boolean
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-[#243041] px-4 py-4">
        <p className="flex items-center gap-2 text-xs font-medium text-[#98A7B5]">
          <span aria-hidden className="grid size-5 place-items-center rounded-full bg-[#1a232e] text-[10px]">
            $
          </span>
          Total Wagered
        </p>
        <p className="mt-2 text-2xl font-bold tabular-nums text-white">
          {loading ? '—' : stats.totalWagered}
        </p>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-bold text-white">Top 3 Wagered Games</h3>
        <div className="overflow-hidden rounded-xl bg-[#243041]">
          {loading ? (
            <p className="px-4 py-8 text-center text-xs text-[#64748b]">Loading…</p>
          ) : stats.topGames.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-[#64748b]">No wagers yet.</p>
          ) : (
            <ul>
              {stats.topGames.map((game) => (
                <li
                  key={game.slug}
                  className="flex items-center gap-3 border-b border-white/5 px-3 py-3 last:border-0"
                >
                  <GameThumb slug={game.slug} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{game.name}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase tracking-wide text-[#64748b]">Wagered</p>
                    <p className="tabular text-sm font-semibold text-white">{game.wagered}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <p className="pb-2 text-center text-xs text-[#64748b]">Joined on {joined}</p>
    </div>
  )
}

function StatTile({
  label,
  value,
  icon,
  className,
}: {
  label: string
  value: string
  icon: ReactNode
  className?: string
}) {
  return (
    <div className={cn('rounded-lg bg-[#1a232e] px-3 py-3', className)}>
      <p className="flex items-center gap-1.5 text-[11px] text-[#98A7B5]">
        {icon}
        {label}
      </p>
      <p className="mt-1.5 text-lg font-bold tabular-nums text-white">{value}</p>
    </div>
  )
}

function GameThumb({ slug }: { slug: string }) {
  if (isGameSlug(slug)) {
    return (
      <div className="size-11 shrink-0 overflow-hidden rounded-lg bg-[#1a232e]">
        <GameArt slug={slug as GameSlug} className="size-full" />
      </div>
    )
  }
  return (
    <div className="grid size-11 shrink-0 place-items-center rounded-lg bg-[#0c2442] text-xs font-bold text-[#00bae6]">
      {slug.slice(0, 2).toUpperCase()}
    </div>
  )
}

function shortId(id: string) {
  if (id.length <= 16) return id
  return `${id.slice(0, 8)}…${id.slice(-6)}`
}
