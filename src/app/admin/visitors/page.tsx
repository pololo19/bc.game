'use client'

import { useCallback, useEffect, useState } from 'react'
import { Globe, MapPin, RefreshCw, Search, Shield } from 'lucide-react'
import { Button } from '@/components/ui/Button'

interface VisitorLogRow {
  id: string
  ip: string
  location: string | null
  country: string | null
  city: string | null
  path: string
  userAgent: string | null
  username: string | null
  createdAt: string
}

export default function AdminVisitorsPage() {
  const [logs, setLogs] = useState<VisitorLogRow[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (search: string) => {
    setLoading(true)
    try {
      const qs = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ''
      const res = await fetch(`/api/visit${qs}`, { cache: 'no-store' })
      if (!res.ok) return
      const data = (await res.json()) as { logs?: VisitorLogRow[] }
      setLogs(data.logs ?? [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load('')
  }, [load])

  return (
    <div className="mx-auto w-full max-w-[1430px] space-y-5 px-3 py-5 sm:px-10 sm:py-7">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="size-5 text-[#0dfde4]" aria-hidden />
            <h1 className="text-xl font-extrabold text-white sm:text-2xl">Visitor Logs</h1>
          </div>
          <p className="mt-1 text-xs text-[#98A7B5]">
            One row per visitor, recorded on their first visit, newest first. Guests included.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void load(query)
            }}
            className="flex items-center gap-2"
          >
            <label className="flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-[#081629] px-3">
              <Search className="size-4 text-[#98A7B5]" aria-hidden />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search IP, city, user…"
                aria-label="Search visitor logs"
                className="w-44 bg-transparent text-xs text-white outline-none placeholder:text-[#64748b] sm:w-56"
              />
            </label>
            <Button type="submit" size="sm" variant="secondary" className="h-10 rounded-xl px-4">
              Search
            </Button>
          </form>

          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={loading}
            onClick={() => void load(query)}
            className="h-10 rounded-xl px-3.5"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Refresh
          </Button>
        </div>
      </header>

      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0C2442] shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
        <div className="overflow-x-auto">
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
              {logs.length === 0 && !loading && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-xs text-[#98A7B5]">
                    No visitor logs yet.
                  </td>
                </tr>
              )}
              {logs.map((row) => (
                <tr key={row.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
                  <td className="tabular whitespace-nowrap px-4 py-3 text-xs text-[#98A7B5]">
                    {new Date(row.createdAt).toLocaleString()}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-white">
                    <span className="inline-flex items-center gap-1.5">
                      <Globe className="size-3.5 text-[#00bae6]" aria-hidden />
                      {row.ip}
                    </span>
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
        </div>
      </div>
    </div>
  )
}
