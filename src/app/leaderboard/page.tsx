'use client'

import { useEffect, useState } from 'react'
import { Trophy } from 'lucide-react'
import { Avatar, VipBadge } from '@/components/art/Icons'
import { Tabs } from '@/components/ui/Tabs'
import { cn } from '@/lib/utils'

interface Row {
  rank: number
  username: string
  value: string
  /**
   * /api/leaderboard serialises the whole VipTier record, so `level` — the
   * index VipBadge keys its metal off — arrives with the row already.
   */
  tier: { level: number; name: string }
}

type Range = 'day' | 'week' | 'all'

export default function LeaderboardPage() {
  const [range, setRange] = useState<Range>('all')
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)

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

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Trophy className="size-6 text-gold" /> Leaderboard
          </h1>
          <p className="mt-1 text-sm text-muted">Ranked by turnover, normalised to USD.</p>
        </div>
        <Tabs
          options={[
            { value: 'day', label: '24h' },
            { value: 'week', label: '7d' },
            { value: 'all', label: 'All time' },
          ]}
          value={range}
          onChange={setRange}
          className="w-64"
          size="sm"
        />
      </header>

      <div className="panel overflow-hidden">
        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-elevated" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-faint">
            No wagers in this window yet.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line-soft text-left text-xs text-faint">
                <th className="px-4 py-3 font-medium">#</th>
                <th className="px-4 py-3 font-medium">Player</th>
                <th className="px-4 py-3 font-medium">Tier</th>
                <th className="px-4 py-3 text-right font-medium">Wagered</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.username} className="border-b border-line-soft/60 last:border-0">
                  <td
                    className={cn(
                      'tabular px-4 py-3 font-bold',
                      row.rank === 1 && 'text-gold',
                      row.rank === 2 && 'text-muted',
                      row.rank === 3 && 'text-[#c47a3d]',
                    )}
                  >
                    {row.rank}
                  </td>
                  <td className="px-4 py-3 font-medium">
                    <span className="flex items-center gap-2.5">
                      <Avatar name={row.username} size={24} />
                      <span className="truncate">{row.username}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {/*
                     * The badge carries the tier's metal, so the label can stay
                     * on a semantic token instead of a dark-only hex.
                     */}
                    <span className="flex items-center gap-2 text-xs font-semibold text-muted">
                      <VipBadge level={row.tier.level} className="size-5" />
                      {row.tier.name}
                    </span>
                  </td>
                  <td className="tabular px-4 py-3 text-right">
                    ${Number(row.value).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
