'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Globe,
  MapPin,
  RefreshCw,
  Shield,
  Ticket,
  Users,
  Wallet,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { cn, formatMultiplier } from '@/lib/utils'

interface AdminOverview {
  stats: {
    users: number
    bets: number
    deposits: number
    withdrawals: number
    visitors: number
  }
  users: {
    id: string
    username: string
    email: string
    wagered: string
    createdAt: string
  }[]
  transactions: {
    id: string
    username: string
    type: string
    currency: string
    amount: string
    createdAt: string
  }[]
  bets: {
    id: string
    username: string
    game: string
    currency: string
    wager: string
    payout: string
    multiplier: number
    won: boolean
    createdAt: string
  }[]
  visitors: {
    id: string
    ip: string
    location: string | null
    path: string
    username: string | null
    createdAt: string
  }[]
  locations: {
    ip: string
    location: string
    usernames: string[]
    guest: boolean
    visits: number
    paths: string[]
    firstSeen: string
    lastSeen: string
  }[]
}

type AdminTab = 'visitors' | 'users' | 'transactions' | 'bets'

const TABS: { value: AdminTab; label: string }[] = [
  { value: 'visitors', label: 'Visitors & IPs' },
  { value: 'users', label: 'Users' },
  { value: 'transactions', label: 'Deposits & Withdrawals' },
  { value: 'bets', label: 'Recent Bets' },
]

export default function AdminPage() {
  const [data, setData] = useState<AdminOverview | null>(null)
  const [tab, setTab] = useState<AdminTab>('visitors')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/overview', { cache: 'no-store' })
      if (!res.ok) return
      setData((await res.json()) as AdminOverview)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="mx-auto w-full max-w-[1430px] space-y-6 px-3 py-5 sm:px-10 sm:py-7">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="size-5 text-[#0dfde4]" aria-hidden />
            <h1 className="text-xl font-extrabold text-white sm:text-2xl">Admin Dashboard</h1>
          </div>
          <p className="mt-1 text-xs text-[#98A7B5]">
            Live overview of visitors, players, wallet transactions, and bets.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/visitors"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-[#0c2442] px-3.5 text-xs font-semibold text-[#7ce6ff] transition-colors hover:border-[#00bae6]/50 hover:text-white"
          >
            <Globe className="size-3.5" aria-hidden />
            Full Visitor Log
          </Link>
          <Link
            href="/admin/bonus-codes"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-[#0c2442] px-3.5 text-xs font-semibold text-[#7ce6ff] transition-colors hover:border-[#00bae6]/50 hover:text-white"
          >
            <Ticket className="size-3.5" aria-hidden />
            Bonus codes
          </Link>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={loading}
            onClick={() => void load()}
            className="h-10 rounded-xl px-3.5"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Refresh
          </Button>
        </div>
      </header>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Real Users"
          value={data ? data.stats.users.toLocaleString() : '—'}
          icon={<Users className="size-4 text-[#0dfde4]" aria-hidden />}
        />
        <StatCard
          label="Visitor Logs"
          value={data ? data.stats.visitors.toLocaleString() : '—'}
          icon={<Globe className="size-4 text-[#38bdf8]" aria-hidden />}
        />
        <StatCard
          label="Deposits / Withdrawals"
          value={
            data
              ? `${data.stats.deposits.toLocaleString()} / ${data.stats.withdrawals.toLocaleString()}`
              : '—'
          }
          icon={<Wallet className="size-4 text-[#fcd34d]" aria-hidden />}
        />
        <StatCard
          label="Total Bets"
          value={data ? data.stats.bets.toLocaleString() : '—'}
          icon={<Activity className="size-4 text-[#a78bfa]" aria-hidden />}
        />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-[#081629] p-1.5">
        {TABS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setTab(item.value)}
            className={cn(
              'rounded-lg px-4 py-2 text-xs font-bold transition-colors sm:text-sm',
              tab === item.value
                ? 'bg-[#00bae6]/20 text-[#0dfde4] ring-1 ring-[#00bae6]/40'
                : 'text-[#98A7B5] hover:bg-white/5 hover:text-white',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Table container */}
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0C2442] shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
        <div className="overflow-x-auto">
          {tab === 'visitors' && (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs font-semibold text-[#0DFDE4]">
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">IP Address</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3">Landing page</th>
                </tr>
              </thead>
              <tbody>
                {(!data || data.visitors.length === 0) && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-xs text-[#98A7B5]">
                      {loading ? 'Loading…' : 'No visitor logs recorded yet.'}
                    </td>
                  </tr>
                )}
                {data?.visitors.map((row) => (
                  <tr key={row.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
                    <td className="tabular whitespace-nowrap px-4 py-3 text-xs text-[#98A7B5]">
                      {new Date(row.createdAt).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-white">
                      {row.ip}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#e2e8f0]">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="size-3.5 shrink-0 text-[#fcd34d]" aria-hidden />
                        {row.location ?? 'Unknown'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-[#7ce6ff]">
                      {row.username ?? <span className="font-normal text-[#94a3b8]">Guest (not signed in)</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[#98A7B5]">
                      {row.path}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'users' && (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs font-semibold text-[#0DFDE4]">
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3 text-right">Wagered (USDT)</th>
                  <th className="px-4 py-3 text-right">Joined</th>
                </tr>
              </thead>
              <tbody>
                {(!data || data.users.length === 0) && (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-xs text-[#98A7B5]">
                      {loading ? 'Loading…' : 'No users found.'}
                    </td>
                  </tr>
                )}
                {data?.users.map((u) => (
                  <tr key={u.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-white">
                      {u.username}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#98A7B5]">{u.email}</td>
                    <td className="tabular whitespace-nowrap px-4 py-3 text-right font-semibold text-[#7ce6ff]">
                      {u.wagered}
                    </td>
                    <td className="tabular whitespace-nowrap px-4 py-3 text-right text-xs text-[#98A7B5]">
                      {new Date(u.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'transactions' && (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs font-semibold text-[#0DFDE4]">
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {(!data || data.transactions.length === 0) && (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-xs text-[#98A7B5]">
                      {loading ? 'Loading…' : 'No deposits or withdrawals yet.'}
                    </td>
                  </tr>
                )}
                {data?.transactions.map((t) => (
                  <tr key={t.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
                    <td className="tabular whitespace-nowrap px-4 py-3 text-xs text-[#98A7B5]">
                      {new Date(t.createdAt).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-white">
                      {t.username}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase',
                          t.type === 'deposit'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300',
                        )}
                      >
                        {t.type === 'deposit' ? (
                          <ArrowDownLeft className="size-3" aria-hidden />
                        ) : (
                          <ArrowUpRight className="size-3" aria-hidden />
                        )}
                        {t.type}
                      </span>
                    </td>
                    <td className="tabular whitespace-nowrap px-4 py-3 text-right font-bold text-white">
                      {t.amount} {t.currency}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'bets' && (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs font-semibold text-[#0DFDE4]">
                  <th className="px-4 py-3">Game</th>
                  <th className="px-4 py-3">Player</th>
                  <th className="px-4 py-3 text-right">Wager</th>
                  <th className="px-4 py-3 text-right">Multiplier</th>
                  <th className="px-4 py-3 text-right">Payout</th>
                </tr>
              </thead>
              <tbody>
                {(!data || data.bets.length === 0) && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-xs text-[#98A7B5]">
                      {loading ? 'Loading…' : 'No bets recorded yet.'}
                    </td>
                  </tr>
                )}
                {data?.bets.map((b) => (
                  <tr key={b.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
                    <td className="whitespace-nowrap px-4 py-3 font-semibold capitalize text-white">
                      {b.game}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-[#7ce6ff]">
                      {b.username}
                    </td>
                    <td className="tabular whitespace-nowrap px-4 py-3 text-right text-white">
                      {b.wager} {b.currency}
                    </td>
                    <td className="tabular whitespace-nowrap px-4 py-3 text-right text-[#98A7B5]">
                      {formatMultiplier(b.multiplier)}
                    </td>
                    <td
                      className={cn(
                        'tabular whitespace-nowrap px-4 py-3 text-right font-bold',
                        b.won ? 'text-[#0dfde4]' : 'text-[#98A7B5]',
                      )}
                    >
                      {b.payout} {b.currency}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}

function StatCard({
  label,
  value,
  icon,
}: {
  label: string
  value: string
  icon: React.ReactNode
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#0C2442] p-4 shadow-[0_8px_24px_rgba(0,0,0,0.22)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#98A7B5]">{label}</span>
        {icon}
      </div>
      <p className="tabular mt-2 text-2xl font-black text-white">{value}</p>
    </div>
  )
}
