'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronDown, MessageSquare, Menu, Wallet as WalletIcon, LogOut, User } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { CURRENCIES } from '@/lib/currencies'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'

interface Props {
  onMenu: () => void
  onToggleChat: () => void
  chatOpen: boolean
}

export function TopBar({ onMenu, onToggleChat, chatOpen }: Props) {
  const { user, balances, currency, setCurrency, openAuth, logout, loading } = useSession()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const active = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0]

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line-soft bg-surface/95 px-3 backdrop-blur sm:px-4">
      <button
        onClick={onMenu}
        aria-label="Open menu"
        className="rounded-lg p-2 text-muted hover:bg-elevated hover:text-ink lg:hidden"
      >
        <Menu className="size-5" />
      </button>

      <div className="flex-1" />

      {loading ? (
        <div className="h-9 w-40 animate-pulse rounded-lg bg-elevated" />
      ) : user ? (
        <>
          {/* Balance + currency switcher */}
          <div className="relative">
            <div className="flex items-stretch overflow-hidden rounded-lg border border-line bg-surface">
              <button
                onClick={() => setPickerOpen((v) => !v)}
                aria-expanded={pickerOpen}
                className="flex items-center gap-2 px-3 text-sm hover:bg-elevated"
              >
                <span className="tabular font-semibold">{balances[currency] ?? '0'}</span>
                <span style={{ color: active.color }} className="font-bold">
                  {active.symbol}
                </span>
                <ChevronDown className="size-3.5 text-faint" />
              </button>
              <Link
                href="/wallet"
                className="flex items-center gap-1.5 bg-brand px-3 text-sm font-bold text-black transition-colors hover:bg-brand/90"
              >
                <WalletIcon className="size-4" />
                <span className="hidden sm:inline">Wallet</span>
              </Link>
            </div>

            {pickerOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setPickerOpen(false)} aria-hidden />
                <ul className="panel animate-rise absolute right-0 z-20 mt-2 w-56 overflow-hidden p-1">
                  {CURRENCIES.map((c) => (
                    <li key={c.code}>
                      <button
                        onClick={() => {
                          setCurrency(c.code)
                          setPickerOpen(false)
                        }}
                        className={cn(
                          'flex w-full items-center justify-between rounded-md px-3 py-2 text-sm transition-colors hover:bg-elevated',
                          c.code === currency && 'bg-elevated',
                        )}
                      >
                        <span className="flex items-center gap-2">
                          <span style={{ color: c.color }} className="w-4 text-center font-bold">
                            {c.symbol}
                          </span>
                          <span className="text-muted">{c.code}</span>
                        </span>
                        <span className="tabular text-xs">{balances[c.code] ?? '0'}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="relative">
            <button
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Account menu"
              aria-expanded={menuOpen}
              className="grid size-9 place-items-center rounded-lg bg-elevated text-sm font-bold uppercase hover:bg-line"
            >
              {user.username.slice(0, 2)}
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} aria-hidden />
                <div className="panel animate-rise absolute right-0 z-20 mt-2 w-52 p-1">
                  <div className="border-b border-line-soft px-3 py-2.5">
                    <p className="truncate text-sm font-semibold">{user.username}</p>
                    <p className="text-xs" style={{ color: user.vip.tier.color }}>
                      {user.vip.tier.name} · {(user.vip.tier.rakeback * 100).toFixed(0)}% rakeback
                    </p>
                  </div>
                  <Link
                    href="/bets"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted hover:bg-elevated hover:text-ink"
                  >
                    <User className="size-4" /> My Bets
                  </Link>
                  <button
                    onClick={() => {
                      setMenuOpen(false)
                      void logout()
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-muted hover:bg-elevated hover:text-ink"
                  >
                    <LogOut className="size-4" /> Sign out
                  </button>
                </div>
              </>
            )}
          </div>
        </>
      ) : (
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="md" onClick={() => openAuth('login')}>
            Sign in
          </Button>
          <Button size="md" onClick={() => openAuth('register')}>
            Register
          </Button>
        </div>
      )}

      <button
        onClick={onToggleChat}
        aria-label="Toggle chat"
        aria-pressed={chatOpen}
        className={cn(
          'hidden rounded-lg p-2 transition-colors md:block',
          chatOpen ? 'bg-elevated text-brand' : 'text-muted hover:bg-elevated hover:text-ink',
        )}
      >
        <MessageSquare className="size-5" />
      </button>
    </header>
  )
}
