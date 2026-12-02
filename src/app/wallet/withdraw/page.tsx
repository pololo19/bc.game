'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, ArrowUpFromLine } from 'lucide-react'
import { CoinIcon } from '@/components/art/Icons'
import { Button } from '@/components/ui/Button'
import { CURRENCIES } from '@/lib/currencies'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { cn } from '@/lib/utils'

export default function WithdrawPage() {
  const { user, balances, currency, setCurrency, openAuth, refresh, setBalance } = useSession()
  const [amount, setAmount] = useState('')
  const [address, setAddress] = useState('')
  const [busy, setBusy] = useState(false)

  const available = balances[currency] ?? '0'
  const config = useMemo(
    () => CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0]!,
    [currency],
  )

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!user) {
      openAuth('login')
      return
    }
    setBusy(true)
    try {
      const res = await fetch('/api/wallet/withdraw', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ currency, amount, address: address.trim() || undefined }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Withdrawal failed')
      toast.success(`Withdrew ${data.withdrawn} ${currency}`)
      setBalance(currency, data.balance)
      setAmount('')
      await refresh()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-3 py-10 text-center sm:px-10">
        <p className="mb-4 text-sm text-muted">Sign in to withdraw.</p>
        <Button onClick={() => openAuth('login')}>Sign in</Button>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[1430px] space-y-6 px-3 py-4 sm:px-10 sm:py-6">
      <header>
        <Link
          href="/wallet"
          className="inline-flex items-center gap-1 text-xs font-semibold text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Wallet
        </Link>
        <h1 className="mt-2 flex items-center gap-2 text-2xl font-bold text-ink">
          <ArrowUpFromLine className="size-6 text-brand" aria-hidden />
          Withdraw
        </h1>
        <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
          Move play-money off your balance. This demo records a ledger withdrawal — no on-chain
          send is broadcast.
        </p>
      </header>

      <form onSubmit={submit} className="panel mx-auto max-w-lg space-y-5 p-5 sm:p-6">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted">Currency</label>
          <div className="flex flex-wrap gap-2">
            {CURRENCIES.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => setCurrency(c.code)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors',
                  c.code === currency
                    ? 'border-brand/50 bg-brand/15 text-ink'
                    : 'border-line bg-surface text-muted hover:border-brand/40 hover:text-ink',
                )}
              >
                <CoinIcon code={c.code} className="size-4" />
                {c.code}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted">
            <label htmlFor="withdraw-amount">Amount</label>
            <button
              type="button"
              className="text-brand hover:underline"
              onClick={() => setAmount(available)}
            >
              Available {available} {currency}
            </button>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 focus-within:border-brand/50">
            <CoinIcon code={currency} className="size-5" />
            <input
              id="withdraw-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={`0.${'0'.repeat(Math.min(4, config.displayDecimals))}`}
              className="tabular h-12 w-full bg-transparent text-sm font-semibold text-ink outline-none placeholder:text-faint"
            />
            <span className="text-xs font-bold text-muted">{currency}</span>
          </div>
        </div>

        <div>
          <label htmlFor="withdraw-address" className="mb-1.5 block text-xs font-medium text-muted">
            Destination address <span className="text-faint">(optional)</span>
          </label>
          <input
            id="withdraw-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Paste a wallet address"
            className="h-12 w-full rounded-xl border border-line bg-surface px-3 font-mono text-sm text-ink outline-none placeholder:text-faint focus:border-brand/50"
          />
        </div>

        <Button type="submit" size="xl" className="w-full" loading={busy} disabled={!amount}>
          Withdraw {currency}
        </Button>
      </form>
    </div>
  )
}
