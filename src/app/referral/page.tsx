'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Check, Copy, Gift, Users } from 'lucide-react'
import { avatarFor } from '@/lib/avatar'
import { Button } from '@/components/ui/Button'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { timeAgo } from '@/lib/utils'

interface InviteRow {
  id: string
  username: string
  avatar: string | null
  bonus: string
  currency: string
  joinedAt: string
}

interface ReferralData {
  code: string
  inviteCount: number
  earned: string
  currency: string
  bonuses: { referrer: string; referee: string }
  invites: InviteRow[]
}

export default function ReferralPage() {
  const { user, openAuth } = useSession()
  const [data, setData] = useState<ReferralData | null>(null)
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      const res = await fetch('/api/referral')
      if (!res.ok) throw new Error('Failed to load referral info')
      setData(await res.json())
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    void load()
  }, [load])

  const link = useMemo(() => {
    if (!data?.code || typeof window === 'undefined') return ''
    return `${window.location.origin}/?ref=${data.code}`
  }, [data?.code])

  async function copy(kind: 'code' | 'link') {
    const value = kind === 'code' ? data?.code : link
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopied(kind)
      toast.success(kind === 'code' ? 'Referral code copied' : 'Invite link copied')
      window.setTimeout(() => setCopied(null), 1600)
    } catch {
      toast.error('Could not copy')
    }
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-3 py-10 text-center sm:px-10">
        <p className="mb-4 text-sm text-muted">Sign in to invite friends and earn bonuses.</p>
        <Button onClick={() => openAuth('login')}>Sign in</Button>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[1430px] space-y-6 px-3 py-4 sm:px-10 sm:py-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-ink">
          <Gift className="size-6 text-brand" aria-hidden />
          Referral
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Invite friends with your code. When they sign up you earn{' '}
          <span className="font-semibold text-brand">
            {data?.bonuses.referrer ?? '50'} {data?.currency ?? 'USDT'}
          </span>
          , and they get{' '}
          <span className="font-semibold text-brand">
            {data?.bonuses.referee ?? '25'} {data?.currency ?? 'USDT'}
          </span>{' '}
          on top of their starter bankroll.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        <StatCard
          label="Friends invited"
          value={loading && !data ? '—' : String(data?.inviteCount ?? 0)}
          icon={<Users className="size-4" />}
        />
        <StatCard
          label="Bonus earned"
          value={loading && !data ? '—' : `${data?.earned ?? '0'} ${data?.currency ?? 'USDT'}`}
          icon={<Gift className="size-4" />}
        />
        <StatCard
          label="Your code"
          value={data?.code ?? (loading ? '…' : '—')}
          icon={<Copy className="size-4" />}
        />
      </div>

      <section className="panel space-y-4 p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-ink">Share your invite</h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <div className="rounded-xl border border-line bg-surface px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-faint">Invite link</p>
            <p className="mt-1 truncate font-mono text-sm text-ink">{link || '—'}</p>
          </div>
          <Button
            className="bz-play h-full min-h-12 text-white hover:opacity-90 sm:min-w-[140px]"
            onClick={() => void copy('link')}
            disabled={!link}
          >
            {copied === 'link' ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied === 'link' ? 'Copied' : 'Copy link'}
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <div className="rounded-xl border border-line bg-surface px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-faint">Referral code</p>
            <p className="mt-1 font-mono text-lg font-bold tracking-wider text-ink">
              {data?.code ?? '—'}
            </p>
          </div>
          <Button
            variant="secondary"
            className="h-full min-h-12 sm:min-w-[140px]"
            onClick={() => void copy('code')}
            disabled={!data?.code}
          >
            {copied === 'code' ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied === 'code' ? 'Copied' : 'Copy code'}
          </Button>
        </div>
      </section>

      <section className="panel overflow-hidden">
        <header className="border-b border-line-soft px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Invited friends</h2>
        </header>
        {!data || data.invites.length === 0 ? (
          <p className="p-8 text-center text-xs text-faint">
            {loading ? 'Loading…' : 'No invites yet — share your link to start earning.'}
          </p>
        ) : (
          <ul className="divide-y divide-line-soft/60">
            {data.invites.map((invite) => (
              <li key={invite.id} className="flex items-center gap-3 px-4 py-3">
                <img
                  src={avatarFor(invite.username, invite.avatar)}
                  alt=""
                  className="size-9 rounded-full object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{invite.username}</p>
                  <p className="text-xs text-faint">Joined {timeAgo(invite.joinedAt)}</p>
                </div>
                <p className="tabular text-sm font-semibold text-brand">
                  +{invite.bonus} {invite.currency}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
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
  icon: ReactNode
}) {
  return (
    <div className="panel flex items-start gap-3 p-4">
      <span className="grid size-9 place-items-center rounded-lg bg-brand/15 text-brand">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className="mt-0.5 truncate text-lg font-bold text-ink">{value}</p>
      </div>
    </div>
  )
}
