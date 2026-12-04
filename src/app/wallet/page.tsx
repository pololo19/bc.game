'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowDownUp, Search } from 'lucide-react'
import { CoinIcon } from '@/components/art/Icons'
import { Button } from '@/components/ui/Button'
import {
  CURRENCIES,
  fromMinor,
  getCurrency,
  toMinor,
  toNumber,
  formatUsd,
  toUsdMinor,
} from '@/lib/currencies'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { cn, formatMultiplier, timeAgo } from '@/lib/utils'

type Tab =
  | 'balance'
  | 'swap'
  | 'vault'
  | 'buy'
  | 'transaction'
  | 'rollover'
  | 'bets'

interface Txn {
  id: string
  type: string
  currency: string
  amount: string
  balanceAfter: string
  createdAt: string
}

interface BetRow {
  id: string
  game: string
  currency: string
  wager: string
  payout: string
  profit: string
  multiplier: number
  won: boolean
  createdAt: string
}

function tabFromHash(): Tab {
  if (typeof window === 'undefined') return 'balance'
  const hash = window.location.hash.replace('#', '')
  if (hash === 'transactions' || hash === 'transaction') return 'transaction'
  if (hash === 'swap') return 'swap'
  if (hash === 'bets' || hash === 'bet-history') return 'bets'
  if (hash === 'rollover') return 'rollover'
  if (hash === 'vault') return 'vault'
  if (hash === 'buy' || hash === 'buy-crypto') return 'buy'
  return 'balance'
}

function usdOf(code: string, amount: string): number {
  try {
    return toNumber(toUsdMinor(toMinor(amount || '0'), code))
  } catch {
    return 0
  }
}

export default function WalletPage() {
  const { user, balances, openAuth, openDeposit, openWithdraw, refresh, setBalance } = useSession()
  const [tab, setTab] = useState<Tab>('balance')
  const [transactions, setTransactions] = useState<Txn[]>([])
  const [bets, setBets] = useState<BetRow[]>([])
  const [hideZero, setHideZero] = useState(true)
  const [query, setQuery] = useState('')
  const [busyFaucet, setBusyFaucet] = useState<string | null>(null)

  const loadWallet = useCallback(async () => {
    if (!user) return
    const res = await fetch('/api/wallet')
    if (!res.ok) return
    const data = await res.json()
    setTransactions(data.transactions ?? [])
  }, [user])

  const loadBets = useCallback(async () => {
    if (!user) return
    const res = await fetch('/api/bets?limit=50')
    if (!res.ok) return
    const data = await res.json()
    setBets(data.bets ?? [])
  }, [user])

  useEffect(() => {
    setTab(tabFromHash())
  }, [])

  useEffect(() => {
    void loadWallet()
  }, [loadWallet])

  useEffect(() => {
    if (tab === 'bets') void loadBets()
  }, [tab, loadBets])

  useEffect(() => {
    if (typeof window === 'undefined' || !user) return
    if (window.location.hash === '#deposit') openDeposit()
    if (window.location.hash === '#withdraw') openWithdraw()
  }, [user, openDeposit, openWithdraw])

  const totalUsd = useMemo(
    () => CURRENCIES.reduce((sum, c) => sum + usdOf(c.code, balances[c.code] ?? '0'), 0),
    [balances],
  )

  const bonusUsd = useMemo(
    () =>
      transactions
        .filter((t) => t.type === 'bonus' || t.type === 'rakeback' || t.type === 'faucet')
        .reduce((sum, t) => {
          const n = Number(t.amount)
          return sum + (n > 0 ? usdOf(t.currency, t.amount) : 0)
        }, 0),
    [transactions],
  )

  const assets = useMemo(() => {
    const q = query.trim().toLowerCase()
    return CURRENCIES.filter((c) => {
      const amount = balances[c.code] ?? '0'
      if (hideZero && Number(amount) === 0) return false
      if (!q) return true
      return c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    })
  }, [balances, hideZero, query])

  async function claim(currency: string) {
    setBusyFaucet(currency)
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
      await loadWallet()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusyFaucet(null)
    }
  }

  function selectTab(next: Tab) {
    setTab(next)
    if (typeof window !== 'undefined') {
      const hash =
        next === 'balance'
          ? 'balance'
          : next === 'transaction'
            ? 'transactions'
            : next === 'bets'
              ? 'bet-history'
              : next
      window.history.replaceState(null, '', `#${hash}`)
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
    <div className="mx-auto w-full max-w-[1430px] px-3 py-4 sm:px-10 sm:py-6">
      <h1 className="mb-5 text-2xl font-bold tracking-wide text-ink sm:text-3xl">
        <span className="bz-text">WALLET</span>
      </h1>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <aside className="panel w-full shrink-0 p-2 lg:w-56">
          <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {(
              [
                { kind: 'tab', id: 'balance', label: 'Balance' },
                { kind: 'deposit', label: 'Deposit' },
                { kind: 'withdraw', label: 'Withdraw' },
                { kind: 'tab', id: 'buy', label: 'Buy Crypto' },
                { kind: 'tab', id: 'swap', label: 'Swap' },
                { kind: 'tab', id: 'vault', label: 'Vault Pro' },
                { kind: 'tab', id: 'transaction', label: 'Transaction' },
                { kind: 'tab', id: 'rollover', label: 'Rollover' },
                { kind: 'tab', id: 'bets', label: 'Bet History' },
              ] as const
            ).map((item) => {
              const active = item.kind === 'tab' && tab === item.id
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    if (item.kind === 'deposit') {
                      selectTab('balance')
                      openDeposit()
                      return
                    }
                    if (item.kind === 'withdraw') {
                      selectTab('balance')
                      openWithdraw()
                      return
                    }
                    selectTab(item.id)
                  }}
                  className={cn(
                    'relative whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors',
                    active
                      ? 'bg-surface text-ink shadow-[inset_0_0_0_1px_rgba(0,186,230,0.35)]'
                      : 'text-muted hover:bg-surface/60 hover:text-ink',
                  )}
                >
                  {active && (
                    <span className="absolute top-1/2 left-0 h-5 w-0.5 -translate-y-1/2 rounded-full bg-brand" />
                  )}
                  {item.label}
                </button>
              )
            })}
          </nav>
        </aside>

        <div className="panel min-w-0 flex-1 p-4 sm:p-5">
          {tab === 'balance' && (
            <BalancePanel
              totalUsd={totalUsd}
              depositUsd={Math.max(0, totalUsd - Math.min(bonusUsd, totalUsd))}
              bonusUsd={0}
              hideZero={hideZero}
              onHideZero={setHideZero}
              query={query}
              onQuery={setQuery}
              assets={assets}
              balances={balances}
              busyFaucet={busyFaucet}
              onDeposit={() => openDeposit()}
              onWithdraw={openWithdraw}
              onFaucet={claim}
            />
          )}

          {tab === 'swap' && (
            <SwapPanel
              balances={balances}
              onDone={async (from, to, nextBalances) => {
                setBalance(from, nextBalances[from]!)
                setBalance(to, nextBalances[to]!)
                await refresh()
                await loadWallet()
              }}
            />
          )}

          {tab === 'buy' && (
            <PlaceholderPanel
              title="Buy Crypto"
              body="Fiat on-ramp is not wired in this demo. Use Deposit with MetaMask / TronLink, or claim faucet funds."
              actionLabel="Open Deposit"
              onAction={() => openDeposit()}
            />
          )}

          {tab === 'vault' && (
            <PlaceholderPanel
              title="Vault Pro"
              body="Lock balances in a vault to prevent impulsive play. Coming soon for this build."
            />
          )}

          {tab === 'transaction' && <TransactionPanel rows={transactions} />}

          {tab === 'rollover' && (
            <RolloverPanel
              rows={transactions.filter(
                (t) => t.type === 'bonus' || t.type === 'rakeback' || t.type === 'faucet',
              )}
            />
          )}

          {tab === 'bets' && <BetsPanel rows={bets} />}
        </div>
      </div>
    </div>
  )
}

function BalancePanel({
  totalUsd,
  depositUsd,
  bonusUsd,
  hideZero,
  onHideZero,
  query,
  onQuery,
  assets,
  balances,
  busyFaucet,
  onDeposit,
  onWithdraw,
  onFaucet,
}: {
  totalUsd: number
  depositUsd: number
  bonusUsd: number
  hideZero: boolean
  onHideZero: (v: boolean) => void
  query: string
  onQuery: (v: string) => void
  assets: typeof CURRENCIES
  balances: Record<string, string>
  busyFaucet: string | null
  onDeposit: () => void
  onWithdraw: () => void
  onFaucet: (code: string) => void
}) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 overflow-hidden rounded-xl border border-line-soft bg-gradient-to-r from-[#0a2a52] via-[#12406e] to-[#0a2a52] px-4 py-4 sm:grid-cols-3">
        <SummaryStat label="Total Balance" value={formatUsd(BigInt(Math.round(totalUsd * 1e8)))} highlight />
        <SummaryStat label="Deposit Balance" value={formatUsd(BigInt(Math.round(depositUsd * 1e8)))} />
        <SummaryStat label="Bonus Balance" value={formatUsd(BigInt(Math.round(bonusUsd * 1e8)))} />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-muted">
          <span
            className={cn(
              'relative h-5 w-9 rounded-full transition-colors',
              hideZero ? 'bg-brand' : 'bg-line',
            )}
          >
            <input
              type="checkbox"
              className="peer sr-only"
              checked={hideZero}
              onChange={(e) => onHideZero(e.target.checked)}
            />
            <span
              className={cn(
                'absolute top-0.5 left-0.5 size-4 rounded-full bg-white transition-transform',
                hideZero && 'translate-x-4',
              )}
            />
          </span>
          Hide 0 balance
        </label>

        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
          <input
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Search"
            className="h-10 w-full rounded-xl border border-line bg-[#12365a] pr-3 pl-9 text-sm text-ink outline-none placeholder:text-faint focus:border-brand/40"
          />
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold tracking-wide text-faint uppercase">Cryptocurrency</p>
        <div className="overflow-hidden rounded-xl border border-line-soft">
          {assets.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-faint">No assets match your filters.</p>
          ) : (
            <ul>
              {assets.map((c) => {
                const amount = balances[c.code] ?? '0'
                const usd = usdOf(c.code, amount)
                return (
                  <li
                    key={c.code}
                    className="flex flex-wrap items-center gap-3 border-b border-line-soft px-4 py-3 last:border-0"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <CoinIcon code={c.code} className="size-9" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-ink">{c.code}</p>
                        <p className="text-xs text-faint">{c.name}</p>
                      </div>
                    </div>
                    <div className="min-w-[7rem] text-right">
                      <p className="tabular text-sm font-semibold text-brand">
                        {usd < 0.01 && Number(amount) > 0 ? '< $0.01' : `$${usd.toFixed(2)}`}
                      </p>
                      <p className="tabular text-xs text-muted">
                        {amount} {c.code}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-sm font-semibold">
                      <button type="button" onClick={onDeposit} className="text-brand hover:underline">
                        Deposit
                      </button>
                      <button type="button" onClick={onWithdraw} className="text-brand hover:underline">
                        Withdraw
                      </button>
                      <button
                        type="button"
                        disabled={busyFaucet === c.code}
                        onClick={() => onFaucet(c.code)}
                        className="text-muted hover:text-ink disabled:opacity-50"
                      >
                        Faucet
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

function SummaryStat({
  label,
  value,
  highlight,
}: {
  label: string
  value: string
  highlight?: boolean
}) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className={cn('mt-1 text-lg font-bold', highlight ? 'bz-text' : 'text-brand')}>{value}</p>
    </div>
  )
}

function sanitizeAmount(raw: string, maxDecimals: number): string {
  let next = raw.replace(/[^\d.]/g, '')
  const firstDot = next.indexOf('.')
  if (firstDot !== -1) {
    next =
      next.slice(0, firstDot + 1) +
      next
        .slice(firstDot + 1)
        .replace(/\./g, '')
        .slice(0, maxDecimals)
  }
  if (next.startsWith('.')) next = `0${next}`
  return next
}

function formatReceive(amount: string, from: string, to: string): string {
  try {
    const minor = toMinor(amount || '0')
    if (minor <= 0n) return '0'
    const usd = toUsdMinor(minor, from)
    const toRate = BigInt(Math.round(getCurrency(to).usdRate * 1e6))
    if (toRate <= 0n) return '0'
    const out = (usd * 1_000_000n) / toRate
    return fromMinor(out, to)
  } catch {
    return '0'
  }
}

function parseBalanceMinor(amount: string): bigint {
  try {
    return toMinor(amount || '0')
  } catch {
    return 0n
  }
}

function SwapPanel({
  balances,
  onDone,
}: {
  balances: Record<string, string>
  onDone: (from: string, to: string, balances: Record<string, string>) => Promise<void>
}) {
  const richest = useMemo(() => {
    let best = 'USDT'
    let bestUsd = -1
    for (const c of CURRENCIES) {
      const usd = usdOf(c.code, balances[c.code] ?? '0')
      if (usd > bestUsd) {
        bestUsd = usd
        best = c.code
      }
    }
    return best
  }, [balances])

  const [from, setFrom] = useState(richest)
  const [to, setTo] = useState(() => (richest === 'ETH' ? 'USDT' : 'ETH'))
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [picker, setPicker] = useState<'from' | 'to' | null>(null)

  const available = balances[from] ?? '0'
  const availableMinor = parseBalanceMinor(available)
  const amountMinor = parseBalanceMinor(amount)
  const rate = getCurrency(from).usdRate / getCurrency(to).usdRate
  const receive = formatReceive(amount, from, to)
  const usdValue = Number(amount || 0) * getCurrency(from).usdRate

  const overBalance = amountMinor > availableMinor
  const canSwap =
    amountMinor > 0n && !overBalance && from !== to && availableMinor > 0n && !busy

  function setPct(pct: number) {
    if (availableMinor <= 0n) {
      toast.error(`No ${from} balance to swap`)
      return
    }
    const portion = (availableMinor * BigInt(Math.round(pct * 10000))) / 10000n
    setAmount(fromMinor(portion, from))
  }

  function flip() {
    const nextFrom = to
    const nextTo = from
    const converted = formatReceive(amount, from, to)
    setFrom(nextFrom)
    setTo(nextTo)
    setAmount(converted === '0' ? '' : converted)
    setPicker(null)
  }

  function choose(side: 'from' | 'to', code: string) {
    if (side === 'from') {
      if (code === to) setTo(from)
      setFrom(code)
      setAmount('')
    } else {
      if (code === from) setFrom(to)
      setTo(code)
    }
    setPicker(null)
  }

  async function submit() {
    if (!canSwap) {
      if (availableMinor <= 0n) toast.error(`Insufficient ${from} balance`)
      else if (overBalance) toast.error(`Amount exceeds available ${from}`)
      else toast.error('Enter a valid swap amount')
      return
    }
    setBusy(true)
    try {
      const res = await fetch('/api/wallet/swap', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ from, to, amount }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Swap failed')
      toast.success(`Swapped ${data.spent} ${from} → ${data.received} ${to}`)
      setAmount('')
      await onDone(from, to, data.balances)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-3">
      <SwapLeg
        label="From"
        amount={amount}
        onAmount={(v) => setAmount(sanitizeAmount(v, getCurrency(from).displayDecimals))}
        code={from}
        balance={available}
        hint={
          amountMinor > 0n
            ? `≈ $${usdValue < 0.01 ? '<0.01' : usdValue.toFixed(2)}`
            : `Balance ${available} ${from}`
        }
        open={picker === 'from'}
        onTogglePicker={() => setPicker((p) => (p === 'from' ? null : 'from'))}
        onPick={(code) => choose('from', code)}
        exclude={to}
        error={overBalance ? 'Exceeds balance' : null}
      />

      <div className="relative z-10 -my-1 flex justify-center">
        <button
          type="button"
          onClick={flip}
          className="bz-play grid size-11 place-items-center rounded-full text-ink shadow-[0_0_20px_rgba(0,186,230,0.35)] transition hover:opacity-90"
          aria-label="Swap direction"
        >
          <ArrowDownUp className="size-5" />
        </button>
      </div>

      <SwapLeg
        label="To"
        amount={receive}
        onAmount={() => undefined}
        code={to}
        balance={balances[to] ?? '0'}
        hint={`Deposit Balance: ${balances[to] ?? '0'}`}
        open={picker === 'to'}
        onTogglePicker={() => setPicker((p) => (p === 'to' ? null : 'to'))}
        onPick={(code) => choose('to', code)}
        exclude={from}
        readOnly
      />

      <div className="flex flex-wrap gap-2">
        {[0.25, 0.5, 0.75, 1].map((pct) => (
          <button
            key={pct}
            type="button"
            disabled={availableMinor <= 0n}
            onClick={() => setPct(pct)}
            className="rounded-lg border border-line bg-[#12365a] px-3 py-1.5 text-xs font-bold text-muted transition-colors hover:border-brand/40 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            {pct * 100}%
          </button>
        ))}
        <button
          type="button"
          disabled={availableMinor <= 0n}
          onClick={() => setPct(1)}
          className="rounded-lg border border-brand/40 bg-brand/15 px-3 py-1.5 text-xs font-bold text-brand transition-colors hover:bg-brand/25 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Max
        </button>
      </div>

      <div className="space-y-2 rounded-xl border border-line-soft bg-[#0a1f38]/80 px-4 py-3 text-xs text-muted">
        <Row
          label="Rate"
          value={`1 ${from} = ${rate >= 1 ? rate.toFixed(4) : rate.toFixed(8)} ${to}`}
        />
        <Row label="Estimated Time" value="Instant" />
        <Row label="Swap fee" value={`0 ${from}`} />
      </div>

      {availableMinor <= 0n && (
        <p className="text-center text-xs text-danger">
          No {from} balance. Claim faucet funds or deposit first.
        </p>
      )}

      <Button
        size="xl"
        className="bz-play w-full text-ink hover:opacity-90 disabled:opacity-40"
        loading={busy}
        disabled={!canSwap}
        onClick={() => void submit()}
      >
        Swap Now
      </Button>
    </div>
  )
}

function SwapLeg({
  label,
  amount,
  onAmount,
  code,
  balance,
  onPick,
  exclude,
  open,
  onTogglePicker,
  readOnly,
  hint,
  error,
}: {
  label: string
  amount: string
  onAmount: (v: string) => void
  code: string
  balance: string
  onPick: (code: string) => void
  exclude: string
  open: boolean
  onTogglePicker: () => void
  readOnly?: boolean
  hint: string
  error?: string | null
}) {
  return (
    <div className="relative rounded-xl border border-line-soft bg-[#12365a] p-4 shadow-[inset_0_1px_0_rgba(124,230,255,0.06)]">
      <div className="mb-2 flex items-center justify-between text-xs text-muted">
        <span className="font-semibold uppercase tracking-wide">{label}</span>
        <span className="tabular">{hint}</span>
      </div>
      <div className="flex items-center gap-3">
        <input
          value={amount}
          readOnly={readOnly}
          onChange={(e) => onAmount(e.target.value)}
          inputMode="decimal"
          placeholder="0.00"
          className={cn(
            'tabular h-11 min-w-0 flex-1 bg-transparent text-xl font-bold outline-none placeholder:text-faint',
            readOnly ? 'text-muted' : 'text-ink',
            error && 'text-danger',
          )}
        />
        <button
          type="button"
          onClick={onTogglePicker}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-[#0c2442] px-2.5 text-sm font-bold text-ink hover:border-brand/40"
        >
          <CoinIcon code={code} className="size-5" />
          {code}
          <span className="text-[10px] text-faint">▾</span>
        </button>
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px]">
        <span className="text-faint">
          Available <span className="tabular text-muted">{balance}</span>
        </span>
        {error ? <span className="font-semibold text-danger">{error}</span> : null}
      </div>

      {open && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-20 cursor-default"
            aria-label="Close asset picker"
            onClick={onTogglePicker}
          />
          <ul className="absolute right-3 bottom-14 z-30 max-h-56 w-48 overflow-y-auto rounded-xl border border-line bg-[#0c2442] p-1 shadow-xl">
            {CURRENCIES.filter((c) => c.code !== exclude).map((c) => (
              <li key={c.code}>
                <button
                  type="button"
                  onClick={() => onPick(c.code)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-surface/60',
                    c.code === code ? 'text-brand' : 'text-ink',
                  )}
                >
                  <CoinIcon code={c.code} className="size-5" />
                  <span className="font-bold">{c.code}</span>
                  <span className="ml-auto text-[10px] text-faint">{c.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span>{label}</span>
      <span className="font-semibold text-ink">{value}</span>
    </div>
  )
}

function PlaceholderPanel({
  title,
  body,
  actionLabel,
  onAction,
}: {
  title: string
  body: string
  actionLabel?: string
  onAction?: () => void
}) {
  return (
    <div className="mx-auto max-w-md py-10 text-center">
      <h2 className="text-lg font-bold text-ink">{title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
      {actionLabel && onAction && (
        <Button className="bz-play mt-5 text-ink hover:opacity-90" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  )
}

function TransactionPanel({ rows }: { rows: Txn[] }) {
  const [asset, setAsset] = useState('all')
  const [type, setType] = useState('all')

  const filtered = rows.filter((r) => {
    if (asset !== 'all' && r.currency !== asset) return false
    if (type !== 'all' && r.type !== type) return false
    return true
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <FilterSelect
          value={asset}
          onChange={setAsset}
          options={[
            { value: 'all', label: 'All Assets' },
            ...CURRENCIES.map((c) => ({ value: c.code, label: c.code })),
          ]}
        />
        <FilterSelect
          value={type}
          onChange={setType}
          options={[
            { value: 'all', label: 'All Type' },
            { value: 'deposit', label: 'Deposit' },
            { value: 'withdrawal', label: 'Withdrawal' },
            { value: 'wager', label: 'Wager' },
            { value: 'payout', label: 'Payout' },
            { value: 'faucet', label: 'Faucet' },
            { value: 'swap', label: 'Swap' },
            { value: 'bonus', label: 'Bonus' },
            { value: 'rakeback', label: 'Rakeback' },
          ]}
        />
      </div>

      <WalletTable
        empty="No transactions yet."
        head={
          <>
            <th className="px-3 py-3 text-left font-medium">Type</th>
            <th className="px-3 py-3 text-left font-medium">Time</th>
            <th className="px-3 py-3 text-right font-medium">Amount</th>
            <th className="hidden px-3 py-3 text-right font-medium sm:table-cell">Balance</th>
          </>
        }
      >
        {filtered.map((t) => {
          const negative = t.amount.startsWith('-')
          return (
            <tr key={t.id} className="border-t border-line-soft">
              <td className="px-3 py-3 capitalize text-muted">{t.type}</td>
              <td className="px-3 py-3 text-xs text-faint">{timeAgo(t.createdAt)}</td>
              <td
                className={cn(
                  'tabular px-3 py-3 text-right font-semibold',
                  negative ? 'text-danger' : 'text-brand',
                )}
              >
                <span className="inline-flex items-center justify-end gap-1.5">
                  {negative ? t.amount : `+${t.amount}`}
                  <CoinIcon code={t.currency} className="size-4" />
                </span>
              </td>
              <td className="tabular hidden px-3 py-3 text-right text-muted sm:table-cell">
                {t.balanceAfter} {t.currency}
              </td>
            </tr>
          )
        })}
      </WalletTable>
    </div>
  )
}

function RolloverPanel({ rows }: { rows: Txn[] }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Bonus and rakeback credits that may carry wagering requirements.
      </p>
      <WalletTable
        empty="No rollover entries yet."
        head={
          <>
            <th className="px-3 py-3 text-left font-medium">Type</th>
            <th className="px-3 py-3 text-left font-medium">Time</th>
            <th className="px-3 py-3 text-right font-medium">Amount</th>
            <th className="px-3 py-3 text-right font-medium">Status</th>
          </>
        }
      >
        {rows.map((t) => (
          <tr key={t.id} className="border-t border-line-soft">
            <td className="px-3 py-3 capitalize text-muted">{t.type}</td>
            <td className="px-3 py-3 text-xs text-faint">
              {new Date(t.createdAt).toLocaleString()}
            </td>
            <td className="tabular px-3 py-3 text-right font-semibold text-brand">
              <span className="inline-flex items-center justify-end gap-1.5">
                +{t.amount}
                <CoinIcon code={t.currency} className="size-4" />
              </span>
            </td>
            <td className="px-3 py-3 text-right text-sm text-brand">● Done</td>
          </tr>
        ))}
      </WalletTable>
    </div>
  )
}

function BetsPanel({ rows }: { rows: BetRow[] }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">Recent casino bets from this account.</p>
        <Link href="/bets" className="text-xs font-semibold text-brand hover:underline">
          Open full history
        </Link>
      </div>
      <WalletTable
        empty="No bets yet."
        head={
          <>
            <th className="px-3 py-3 text-left font-medium">Type</th>
            <th className="px-3 py-3 text-left font-medium">Time</th>
            <th className="px-3 py-3 text-right font-medium">Payout</th>
            <th className="px-3 py-3 text-right font-medium">Profit</th>
          </>
        }
      >
        {rows.map((b) => {
          const negative = b.profit.startsWith('-') || Number(b.profit) < 0
          return (
            <tr key={b.id} className="border-t border-line-soft">
              <td className="px-3 py-3 capitalize text-muted">{b.game}</td>
              <td className="px-3 py-3 text-xs text-faint">
                {new Date(b.createdAt).toLocaleString()}
              </td>
              <td className="tabular px-3 py-3 text-right text-ink">
                {formatMultiplier(b.multiplier)}
              </td>
              <td
                className={cn(
                  'tabular px-3 py-3 text-right font-semibold',
                  negative ? 'text-danger' : 'text-brand',
                )}
              >
                <span className="inline-flex items-center justify-end gap-1.5">
                  {negative ? b.profit : `+${b.profit}`}
                  <CoinIcon code={b.currency} className="size-4" />
                </span>
              </td>
            </tr>
          )
        })}
      </WalletTable>
    </div>
  )
}

function FilterSelect({
  value,
  onChange,
  options,
}: {
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 rounded-lg border border-line bg-[#12365a] px-3 text-xs font-semibold text-muted outline-none"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

function WalletTable({
  head,
  children,
  empty,
}: {
  head: React.ReactNode
  children: React.ReactNode
  empty: string
}) {
  const rows = Array.isArray(children) ? children : [children]
  const hasRows = rows.filter(Boolean).length > 0

  return (
    <div className="overflow-hidden rounded-xl border border-line-soft">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-[#12365a] text-xs text-faint">{head}</tr>
          </thead>
          <tbody>
            {hasRows ? (
              children
            ) : (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-sm text-faint">
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
