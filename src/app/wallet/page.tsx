'use client'

import { useCallback, useEffect, useState } from 'react'
import { CoinIcon } from '@/components/art/Icons'
import { Button } from '@/components/ui/Button'
import { CURRENCIES } from '@/lib/currencies'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { timeAgo } from '@/lib/utils'

interface Txn {
  id: string
  type: string
  currency: string
  amount: string
  balanceAfter: string
  createdAt: string
}

export default function WalletPage() {
  const { user, balances, openAuth, refresh } = useSession()
  const [transactions, setTransactions] = useState<Txn[]>([])
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    const res = await fetch('/api/wallet')
    if (!res.ok) return
    const data = await res.json()
    setTransactions(data.transactions ?? [])
  }, [user])

  useEffect(() => {
    void load()
  }, [load])

  async function claim(currency: string) {
    setBusy(currency)
    try {
      const res = await fetch('/api/wallet/faucet', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ currency }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast.success(`Credited ${data.credited} ${currency}`)
      await refresh()
      await load()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md p-10 text-center">
        <p className="mb-4 text-sm text-muted">Sign in to view your wallet.</p>
        <Button onClick={() => openAuth('login')}>Sign in</Button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold">Wallet</h1>
        <p className="mt-1 text-sm text-muted">
          Play-money balances. The faucet stands in for an on-chain deposit — it is where a real
          deposit watcher would credit your account.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CURRENCIES.map((currency) => (
          <div key={currency.code} className="panel flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2.5 text-sm font-semibold">
                <CoinIcon code={currency.code} className="size-8" />
                {currency.code}
              </span>
              <span className="text-xs text-faint">{currency.name}</span>
            </div>
            <p className="tabular text-xl font-bold">{balances[currency.code] ?? '0'}</p>
            <Button
              variant="secondary"
              size="sm"
              loading={busy === currency.code}
              onClick={() => claim(currency.code)}
            >
              Claim {currency.faucet} {currency.code}
            </Button>
          </div>
        ))}
      </div>

      <section className="panel overflow-hidden">
        <header className="border-b border-line-soft px-4 py-3">
          <h2 className="text-sm font-semibold">Recent transactions</h2>
        </header>
        {transactions.length === 0 ? (
          <p className="p-8 text-center text-xs text-faint">Nothing here yet.</p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="w-full text-sm">
              <tbody>
                {transactions.map((t) => (
                  <tr key={t.id} className="border-b border-line-soft/60 last:border-0">
                    <td className="px-4 py-2.5 capitalize text-muted">{t.type}</td>
                    <td className="px-4 py-2.5 text-xs text-faint">{timeAgo(t.createdAt)}</td>
                    <td
                      className={`tabular px-4 py-2.5 text-right font-medium ${
                        t.amount.startsWith('-') ? 'text-faint' : 'text-brand'
                      }`}
                    >
                      {t.amount.startsWith('-') ? t.amount : `+${t.amount}`} {t.currency}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
