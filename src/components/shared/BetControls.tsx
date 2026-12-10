'use client'

import { type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { CURRENCIES } from '@/lib/currencies'
import { displayedBalance, useSession } from '@/store/session'
import { cn } from '@/lib/utils'

interface Props {
  wager: string
  onWagerChange: (value: string) => void
  onBet: () => void
  betLabel?: string
  betDisabled?: boolean
  busy?: boolean
  profitOnWin?: string | null
  children?: ReactNode
  /** Rendered under the bet button — used by Mines/Crash for cashout controls. */
  footer?: ReactNode
}

const QUICK = [
  { label: '½', apply: (n: number) => n / 2 },
  { label: '2×', apply: (n: number) => n * 2 },
]

export function BetControls({
  wager,
  onWagerChange,
  onBet,
  betLabel = 'Bet',
  betDisabled,
  busy,
  profitOnWin,
  children,
  footer,
}: Props) {
  const session = useSession()
  const { user, balances, currency, openAuth } = session
  const config = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0]
  const balance = Number(balances[currency] ?? 0)

  function adjust(fn: (n: number) => number) {
    const current = Number(wager) || 0
    const next = Math.max(0, fn(current))
    onWagerChange(trim(next, config.displayDecimals))
  }

  const overBalance = Number(wager) > balance

  return (
    <div className="panel flex w-full flex-col gap-4 p-4 lg:w-80 lg:shrink-0">
      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted">
          <span>Bet amount</span>
          <span className="tabular text-faint">
            {displayedBalance(session, currency)} {currency}
          </span>
        </div>
        <div
          className={cn(
            'flex items-center gap-1 rounded-lg border bg-surface pr-1 pl-3 transition-colors focus-within:border-brand/60',
            overBalance ? 'border-danger/60' : 'border-line',
          )}
        >
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={wager}
            onChange={(e) => onWagerChange(e.target.value)}
            className="tabular no-spin h-10 w-full min-w-0 bg-transparent text-sm outline-none"
          />
          <span className="shrink-0 font-bold" style={{ color: config.color }}>
            {config.symbol}
          </span>
          {QUICK.map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={() => adjust(q.apply)}
              className="h-7 shrink-0 rounded-md bg-elevated px-2 text-xs font-semibold text-muted transition-colors hover:bg-line hover:text-ink"
            >
              {q.label}
            </button>
          ))}
        </div>
        {overBalance && <p className="mt-1 text-xs text-danger">Not enough {currency}</p>}
      </div>

      {children}

      {profitOnWin !== null && profitOnWin !== undefined && (
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted">Profit on win</p>
          <div className="flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-2.5">
            <span className="tabular text-sm text-brand">{profitOnWin}</span>
            <span className="font-bold" style={{ color: config.color }}>
              {config.symbol}
            </span>
          </div>
        </div>
      )}

      {user ? (
        <Button
          size="xl"
          onClick={onBet}
          loading={busy}
          disabled={betDisabled || overBalance}
          className="w-full"
        >
          {betLabel}
        </Button>
      ) : (
        <Button size="xl" onClick={() => openAuth('login')} className="w-full">
          Sign in to play
        </Button>
      )}

      {footer}
    </div>
  )
}

function trim(value: number, decimals: number): string {
  return String(Number(value.toFixed(decimals)))
}
