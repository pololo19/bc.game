'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react'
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

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (window.location.hash !== '#transactions') return
    const el = document.getElementById('transactions')
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [transactions.length])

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
      <div className="mx-auto max-w-md px-3 py-10 text-center sm:px-10">
        <p className="mb-4 text-sm text-muted">Sign in to view your wallet.</p>
        <Button onClick={() => openAuth('login')}>Sign in</Button>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[1430px] space-y-6 px-3 py-4 sm:px-10 sm:py-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Wallet</h1>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Play-money balances. Claim faucet funds as a deposit stand-in, or withdraw to the ledger.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="#deposit"
            className="bz-play inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-white hover:opacity-90"
          >
            <ArrowDownToLine className="size-4" aria-hidden />
            Deposit
          </a>
          <Link
            href="/wallet/withdraw"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-brand/40 bg-brand/15 px-4 text-sm font-semibold text-brand transition-colors hover:bg-brand/25 hover:text-white"
          >
            <ArrowUpFromLine className="size-4" aria-hidden />
            Withdraw
          </Link>
        </div>
      </header>

      <section id="deposit" className="grid scroll-mt-24 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CURRENCIES.map((currency) => (
          <div key={currency.code} className="panel flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2.5 text-sm font-semibold text-ink">
                <CoinIcon code={currency.code} className="size-8" />
                {currency.code}
              </span>
              <span className="text-xs text-faint">{currency.name}</span>
            </div>
            <p className="tabular text-xl font-bold text-ink">{balances[currency.code] ?? '0'}</p>
            <Button
              size="sm"
              className="bz-play w-full text-white hover:opacity-90"
              loading={busy === currency.code}
              onClick={() => claim(currency.code)}
            >
              Claim {currency.faucet} {currency.code}
            </Button>
          </div>
        ))}
      </section>

      <section id="transactions" className="panel scroll-mt-24 overflow-hidden">
        <header className="border-b border-line-soft px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Recent transactions</h2>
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
