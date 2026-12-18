'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, Copy, RefreshCw, Ticket } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import { generatePromoCode } from '@/lib/bonus-code'

interface BonusCodeRow {
  id: string
  code: string
  amount: string
  currency: string
  maxUses: number | null
  usedCount: number
  endsAt: string | null
  active: boolean
  note: string | null
  createdAt: string
}

export default function AdminBonusCodesPage() {
  const [codes, setCodes] = useState<BonusCodeRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const [code, setCode] = useState(() => generatePromoCode())
  const [amount, setAmount] = useState('10')
  const [maxUses, setMaxUses] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [note, setNote] = useState('')
  const [copied, setCopied] = useState<string | null>(null)

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const res = await fetch('/api/admin/bonus-codes', { cache: 'no-store' })
      const data = (await res.json()) as { codes?: BonusCodeRow[]; error?: string }
      if (!res.ok) throw new Error(data.error ?? 'Could not load codes')
      setCodes(data.codes ?? [])
    } catch (err) {
      setError((err as Error).message)
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setOk(null)
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) {
      setError('Enter a valid USDT amount.')
      return
    }
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        code: (code.trim() || generatePromoCode()).toUpperCase(),
        amount: value,
      }
      if (maxUses.trim()) {
        const uses = Number(maxUses)
        if (!Number.isInteger(uses) || uses <= 0) {
          setError('Max uses must be a whole number greater than 0.')
          return
        }
        payload.maxUses = uses
      }
      if (endsAt.trim()) {
        const expiry = new Date(endsAt)
        if (!Number.isFinite(expiry.getTime())) {
          setError('Expiry date is invalid.')
          return
        }
        payload.endsAt = expiry.toISOString()
      }
      if (note.trim()) payload.note = note.trim()

      const res = await fetch('/api/admin/bonus-codes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = (await res.json()) as { error?: string; code?: BonusCodeRow }
      if (!res.ok) throw new Error(data.error ?? 'Could not create code')
      setCode(generatePromoCode())
      setNote('')
      setMaxUses('')
      setEndsAt('')
      setOk(`${data.code?.code ?? 'Code'} created`)
      await load(true)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  async function toggle(row: BonusCodeRow) {
    setError(null)
    const res = await fetch(`/api/admin/bonus-codes/${row.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ active: !row.active }),
    })
    if (!res.ok) {
      const data = (await res.json()) as { error?: string }
      setError(data.error ?? 'Could not update code')
      return
    }
    await load(true)
  }

  async function remove(row: BonusCodeRow) {
    if (!confirm(`Delete bonus code ${row.code}?`)) return
    setError(null)
    const res = await fetch(`/api/admin/bonus-codes/${row.id}`, { method: 'DELETE' })
    if (!res.ok) {
      const data = (await res.json()) as { error?: string }
      setError(data.error ?? 'Could not delete code')
      return
    }
    await load(true)
  }

  return (
    <div className="mx-auto w-full max-w-[1430px] space-y-5 px-3 py-5 sm:px-10 sm:py-7">
      <header>
        <Link href="/admin" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-[#7ce6ff] hover:underline">
          <ArrowLeft className="size-3.5" />
          Dashboard
        </Link>
        <div className="flex items-center gap-2">
          <Ticket className="size-5 text-[#0dfde4]" aria-hidden />
          <h1 className="text-xl font-extrabold text-white sm:text-2xl">Bonus codes</h1>
        </div>
        <p className="mt-1 text-xs text-[#98A7B5]">
          The <span className="font-mono text-white">Code</span> column is what you share. Players redeem it on{' '}
          <Link href="/bonus" className="font-semibold text-[#7ce6ff] hover:underline">
            /bonus
          </Link>
          {' '}for USDT (signed in, once per account).
        </p>
      </header>

      <form onSubmit={(e) => void create(e)} className="space-y-3 rounded-2xl border border-white/10 bg-[#0C2442] p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs font-semibold text-[#98A7B5]">
            Code
            <span className="mt-1 flex gap-2">
              <input
                minLength={3}
                maxLength={32}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Auto-generated"
                autoComplete="off"
                className="h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#081629] px-3 font-mono text-sm uppercase text-white outline-none focus:border-[#00bae6]"
              />
              <button
                type="button"
                onClick={() => setCode(generatePromoCode())}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-[#081629] px-3 text-[11px] font-bold uppercase tracking-wide text-[#7ce6ff] hover:bg-white/5"
                title="Generate a new random code"
              >
                <RefreshCw className="size-3.5" aria-hidden />
                Random
              </button>
            </span>
          </label>
          <label className="block text-xs font-semibold text-[#98A7B5]">
            Amount (USDT)
            <input
              required
              type="number"
              min="1"
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-[#081629] px-3 text-sm text-white outline-none focus:border-[#00bae6]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#98A7B5]">
            Max uses <span className="font-normal text-[#64748b]">(blank = unlimited)</span>
            <input
              type="number"
              min="1"
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              placeholder="Unlimited"
              className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-[#081629] px-3 text-sm text-white outline-none focus:border-[#00bae6]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#98A7B5]">
            Expires <span className="font-normal text-[#64748b]">(optional)</span>
            <input
              type="datetime-local"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-[#081629] px-3 text-sm text-white outline-none focus:border-[#00bae6] [color-scheme:dark]"
            />
          </label>
        </div>
        <label className="block text-xs font-semibold text-[#98A7B5]">
          Note <span className="font-normal text-[#64748b]">(optional)</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Internal note"
            className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-[#081629] px-3 text-sm text-white outline-none focus:border-[#00bae6]"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={saving} className="h-10 min-w-[140px] rounded-xl">
            Create code
          </Button>
          {ok && <p className="text-xs font-semibold text-[#0dfde4]">{ok}</p>}
          {error && <p className="text-xs font-semibold text-rose-400">{error}</p>}
        </div>
      </form>

      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0C2442]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs font-semibold text-[#0DFDE4]">
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Uses</th>
                <th className="px-4 py-3">Expires</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-xs text-[#98A7B5]">
                    Loading…
                  </td>
                </tr>
              )}
              {!loading && codes.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-xs text-[#98A7B5]">
                    No bonus codes yet. Create one above.
                  </td>
                </tr>
              )}
              {codes.map((row) => {
                const expired = row.endsAt ? new Date(row.endsAt) < new Date() : false
                return (
                  <tr key={row.id} className="border-b border-white/5 last:border-0">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-white">{row.code}</span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(row.code)
                            setCopied(row.id)
                            window.setTimeout(() => setCopied((id) => (id === row.id ? null : id)), 1500)
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#7ce6ff] hover:bg-white/5"
                          aria-label={`Copy ${row.code}`}
                        >
                          {copied === row.id ? <Check className="size-3" /> : <Copy className="size-3" />}
                          {copied === row.id ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      {row.note && <span className="mt-0.5 block text-[11px] text-[#98A7B5]">{row.note}</span>}
                    </td>
                    <td className="tabular px-4 py-3 font-semibold text-[#7ce6ff]">
                      {row.amount} {row.currency}
                    </td>
                    <td className="tabular px-4 py-3 text-[#e2e8f0]">
                      {row.usedCount}
                      {row.maxUses != null ? ` / ${row.maxUses}` : ' / ∞'}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#98A7B5]">
                      {row.endsAt ? new Date(row.endsAt).toLocaleString() : 'Never'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wide',
                          !row.active || expired
                            ? 'bg-white/10 text-[#94a3b8]'
                            : 'bg-[#0dfde4]/15 text-[#0dfde4]',
                        )}
                      >
                        {!row.active ? 'Off' : expired ? 'Expired' : 'Live'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void toggle(row)}
                        className="mr-2 text-xs font-semibold text-[#7ce6ff] hover:underline"
                      >
                        {row.active ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(row)}
                        className="text-xs font-semibold text-rose-400 hover:underline"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
