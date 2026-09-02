'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Tabs } from '@/components/ui/Tabs'
import { floatsBrowser, sha256Hex } from '@/lib/rng-browser'
import { diceFromFloats } from '@/lib/games/dice'
import { limboFromFloats } from '@/lib/games/limbo'
import { plinkoFromFloats } from '@/lib/games/plinko'
import { wheelFromFloats } from '@/lib/games/wheel'
import { minesFromFloats } from '@/lib/games/mines'
import { cn } from '@/lib/utils'

type Game = 'dice' | 'limbo' | 'plinko' | 'wheel' | 'mines'

/**
 * Recomputes a bet from its seeds, in the browser. Everything below runs on the
 * user's machine — the page never asks the server what the answer should be.
 */
export function Verifier() {
  const [game, setGame] = useState<Game>('dice')
  const [serverSeed, setServerSeed] = useState('')
  const [clientSeed, setClientSeed] = useState('')
  const [nonce, setNonce] = useState('1')
  const [hashCheck, setHashCheck] = useState<string | null>(null)
  const [output, setOutput] = useState<Record<string, unknown> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function verify() {
    setError(null)
    setOutput(null)
    setBusy(true)
    try {
      if (!serverSeed || !clientSeed) throw new Error('Enter both seeds')
      const n = Number(nonce)
      if (!Number.isInteger(n) || n < 0) throw new Error('Nonce must be a whole number')

      setHashCheck(await sha256Hex(serverSeed))

      const count = game === 'plinko' ? 16 : game === 'mines' ? 5 : 1
      const draws = await floatsBrowser(serverSeed, clientSeed, n, count)

      switch (game) {
        case 'dice':
          setOutput(diceFromFloats(draws, { target: 50, direction: 'over' }) as never)
          break
        case 'limbo':
          setOutput(limboFromFloats(draws, { targetMultiplier: 2 }) as never)
          break
        case 'plinko':
          setOutput(plinkoFromFloats(draws, { rows: 16, risk: 'medium' }) as never)
          break
        case 'wheel':
          setOutput(wheelFromFloats(draws, { segments: 20, risk: 'medium' }) as never)
          break
        case 'mines':
          setOutput({ mines: minesFromFloats(draws, 5) })
          break
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="panel space-y-4 p-5">
      <div>
        <h2 className="text-base font-semibold">Verify a bet</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Rotate your seeds first — the server seed is only revealed once it can no longer be used.
          Then paste it here with the client seed and nonce from any bet in your history.
        </p>
      </div>

      <Tabs
        options={[
          { value: 'dice', label: 'Dice' },
          { value: 'limbo', label: 'Limbo' },
          { value: 'mines', label: 'Mines' },
          { value: 'plinko', label: 'Plinko' },
          { value: 'wheel', label: 'Wheel' },
        ]}
        value={game}
        onChange={setGame}
        size="sm"
      />

      <Input
        label="Server seed (revealed)"
        value={serverSeed}
        onChange={(e) => setServerSeed(e.target.value.trim())}
        placeholder="64 hex characters"
        spellCheck={false}
      />
      <Input
        label="Client seed"
        value={clientSeed}
        onChange={(e) => setClientSeed(e.target.value.trim())}
        spellCheck={false}
      />
      <Input
        label="Nonce"
        type="number"
        value={nonce}
        onChange={(e) => setNonce(e.target.value)}
      />

      <Button onClick={verify} loading={busy} className="w-full">
        Verify in my browser
      </Button>

      {error && <p className="text-xs text-danger">{error}</p>}

      {hashCheck && (
        <div className="rounded-lg border border-line-soft bg-surface p-3">
          <p className="mb-1 text-xs font-medium text-muted">
            sha256(server seed) — compare against the hash you were shown before betting
          </p>
          <p className="font-mono text-[11px] break-all text-brand">{hashCheck}</p>
        </div>
      )}

      {output && (
        <div className="rounded-lg border border-line-soft bg-surface p-3">
          <p className="mb-1.5 text-xs font-medium text-muted">Recomputed outcome</p>
          <pre className={cn('overflow-x-auto font-mono text-[11px] text-ink')}>
            {JSON.stringify(output, null, 2)}
          </pre>
          <p className="mt-2 text-[11px] text-faint">
            Default game settings are used here; the raw roll / path is what proves the seed, and it
            does not depend on your bet size or target.
          </p>
        </div>
      )}
    </div>
  )
}
