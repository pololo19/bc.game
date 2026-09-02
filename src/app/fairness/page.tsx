'use client'

import { useCallback, useEffect, useState } from 'react'
import { Copy, RefreshCw, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Verifier } from '@/components/shared/Verifier'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'

interface Seeds {
  active: { serverSeedHash: string; clientSeed: string; nonce: number } | null
  previous: {
    serverSeed: string
    serverSeedHash: string
    clientSeed: string
    nonce: number
    revealedAt: string
  }[]
}

export default function FairnessPage() {
  const { user, openAuth } = useSession()
  const [seeds, setSeeds] = useState<Seeds | null>(null)
  const [nextClientSeed, setNextClientSeed] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!user) return
    const res = await fetch('/api/seeds')
    if (res.ok) setSeeds(await res.json())
  }, [user])

  useEffect(() => {
    void load()
  }, [load])

  async function rotate() {
    setBusy(true)
    try {
      const res = await fetch('/api/seeds', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ clientSeed: nextClientSeed || undefined }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setNextClientSeed('')
      await load()
      toast.success('Seeds rotated — the old server seed is now revealed')
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <ShieldCheck className="size-6 text-brand" /> Provably Fair
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          Before you bet, the server publishes <code className="text-ink">sha256(serverSeed)</code>.
          It cannot change the seed afterwards without breaking that hash. You pick the client seed,
          and every bet consumes the next nonce. Rotate your seeds whenever you like — the old
          server seed is revealed on rotation, and every bet made under it becomes reproducible.
        </p>
      </header>

      <section className="panel space-y-4 p-5">
        <h2 className="text-base font-semibold">Your seed pair</h2>

        {!user ? (
          <div className="py-4 text-center">
            <p className="mb-3 text-sm text-muted">Sign in to see and rotate your seeds.</p>
            <Button onClick={() => openAuth('login')}>Sign in</Button>
          </div>
        ) : !seeds?.active ? (
          <p className="text-sm text-faint">Loading…</p>
        ) : (
          <>
            <Field
              label="Active server seed hash (commitment)"
              value={seeds.active.serverSeedHash}
            />
            <Field label="Client seed" value={seeds.active.clientSeed} />
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-line-soft bg-surface p-3">
                <p className="text-xs text-muted">Bets on this pair</p>
                <p className="tabular text-lg font-semibold">{seeds.active.nonce}</p>
              </div>
              <div className="rounded-lg border border-line-soft bg-surface p-3">
                <p className="text-xs text-muted">House edge</p>
                <p className="tabular text-lg font-semibold">1.00%</p>
              </div>
            </div>

            <div className="border-t border-line-soft pt-4">
              <Input
                label="New client seed"
                hint="Optional — random if blank"
                value={nextClientSeed}
                onChange={(e) => setNextClientSeed(e.target.value)}
                placeholder="pick-anything-you-like"
              />
              <Button onClick={rotate} loading={busy} className="mt-3 w-full">
                <RefreshCw className="size-4" /> Rotate seeds &amp; reveal current server seed
              </Button>
            </div>
          </>
        )}
      </section>

      {seeds && seeds.previous.length > 0 && (
        <section className="panel space-y-3 p-5">
          <h2 className="text-base font-semibold">Revealed seeds</h2>
          {seeds.previous.map((seed) => (
            <details key={seed.serverSeedHash} className="rounded-lg border border-line-soft bg-surface p-3">
              <summary className="cursor-pointer text-xs text-muted">
                {seed.nonce} bets · client seed{' '}
                <span className="font-mono text-ink">{seed.clientSeed}</span>
              </summary>
              <div className="mt-3 space-y-2">
                <Field label="Server seed" value={seed.serverSeed} small />
                <Field label="Committed hash" value={seed.serverSeedHash} small />
              </div>
            </details>
          ))}
        </section>
      )}

      <Verifier />
    </div>
  )
}

function Field({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <div>
      <p className="mb-1 flex items-center justify-between text-xs font-medium text-muted">
        {label}
        <button
          onClick={() => {
            navigator.clipboard?.writeText(value)
            toast.success('Copied')
          }}
          className="flex items-center gap-1 text-faint hover:text-ink"
        >
          <Copy className="size-3" /> Copy
        </button>
      </p>
      <p
        className={`rounded-lg border border-line-soft bg-surface p-2.5 font-mono break-all ${
          small ? 'text-[10px]' : 'text-[11px]'
        }`}
      >
        {value}
      </p>
    </div>
  )
}
