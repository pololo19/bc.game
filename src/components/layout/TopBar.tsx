'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowUpFromLine,
  ChevronDown,
  Clock3,
  Crown,
  Gift,
  LogOut,
  Menu,
  MessageSquare,
  Receipt,
  Search,
  Settings,
  UserRound,
  Wallet,
  X,
} from 'lucide-react'
import { CoinIcon } from '@/components/art/Icons'
import { GameArt } from '@/components/art/GameArt'
import { avatarFor } from '@/lib/avatar'
import { CURRENCIES } from '@/lib/currencies'
import { GAMES } from '@/lib/games'
import { displayedBalance, displayedBalanceUsd, useSession } from '@/store/session'
import { cn } from '@/lib/utils'
import { isXmas } from '@/lib/xmas'
interface Props {
  onMenu: () => void
  onToggleChat: () => void
  chatOpen: boolean
}

export function TopBar({ onMenu, onToggleChat, chatOpen }: Props) {
  const session = useSession()
  const {
    user,
    currency,
    setCurrency,
    openAuth,
    openDeposit,
    openWithdraw,
    openProfile,
    logout,
    loading,
  } = session
  const [pickerOpen, setPickerOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const balanceButton = useRef<HTMLButtonElement>(null)
  const displayBalance = (code: string) => displayedBalance(session, code)
  const displayUsd = (code: string) => displayedBalanceUsd(session, code)
  const games = GAMES.filter((game) => game.name.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <header className="sticky top-0 z-20 h-header shrink-0 border-b border-white/8 bg-[#0b0e11]/85 shadow-[0_9px_17px_rgba(0,0,0,0.35)] backdrop-blur-xl">
      <div className="mx-auto flex h-full w-full max-w-[1430px] items-center justify-between gap-3 px-3 sm:px-10">
        <div className="flex items-center gap-2 lg:hidden">
          <button
            type="button"
            onClick={onMenu}
            aria-label="Open menu"
            className="grid size-10 place-items-center rounded-md text-muted hover:bg-elevated hover:text-white"
          >
            <Menu className="size-5" />
          </button>
          <Link href="/" className="flex items-center">
            <img src="/img/logo-mobile.png" alt="Home" className="h-10 w-auto max-w-[26px] object-contain" />
          </Link>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <div className="relative hidden sm:block">
            <button
              type="button"
              aria-label="Search games"
              aria-expanded={searchOpen}
              onClick={() => {
                setSearchOpen((v) => !v)
                setPickerOpen(false)
                setMenuOpen(false)
              }}
              className="grid size-10 place-items-center rounded-xl text-muted hover:bg-elevated hover:text-white"
            >
              <Search className="size-5" />
            </button>
            {searchOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setSearchOpen(false)} aria-hidden />
                <div className="absolute right-0 z-20 mt-2 w-[min(92vw,24rem)] rounded-xl border border-white/10 bg-surface p-3 shadow-2xl">
                  <label className="flex items-center gap-2 rounded-lg bg-elevated px-3">
                    <Search className="size-4 text-muted" />
                    <input
                      autoFocus
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') setSearchOpen(false)
                      }}
                      placeholder="Search games"
                      aria-label="Search games"
                      className="h-10 w-full bg-transparent text-sm text-white outline-none placeholder:text-muted"
                    />
                    {query && (
                      <button type="button" aria-label="Clear search" onClick={() => setQuery('')}>
                        <X className="size-4 text-muted" />
                      </button>
                    )}
                  </label>
                  <ul className="mt-2 max-h-80 overflow-auto">
                    {games.map((game) => (
                      <li key={game.slug}>
                        <Link
                          href={`/game/${game.slug}`}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-elevated"
                        >
                          <span className="size-12 shrink-0 overflow-hidden rounded-lg bg-panel">
                            <GameArt slug={game.slug} />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-white">{game.name}</span>
                            <span className="block truncate text-xs text-muted">{game.tagline}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                    {games.length === 0 && (
                      <li className="px-2 py-6 text-center text-sm text-muted">No matching games</li>
                    )}
                  </ul>
                </div>
              </>
            )}
          </div>

          {loading ? (
            <div className="h-10 w-36 animate-pulse rounded-xl bg-elevated" />
          ) : user ? (
            <>
              <div
                className="relative w-56 max-w-[calc(100vw-8rem)] shrink-0"
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && pickerOpen) {
                    setPickerOpen(false)
                    balanceButton.current?.focus()
                  }
                }}
              >
                <div className="flex h-10 items-center gap-1 rounded-xl bg-elevated p-1">
                  <button
                    ref={balanceButton}
                    type="button"
                    aria-expanded={pickerOpen}
                    aria-label={`Balance ${displayUsd(currency)} (${displayBalance(currency)} ${currency}). Change currency`}
                    onClick={() => {
                      setPickerOpen((v) => !v)
                      setMenuOpen(false)
                      setSearchOpen(false)
                    }}
                    className="flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-lg px-2 text-sm hover:bg-white/5"
                  >
                    <CoinIcon code={currency} className="size-4" />
                    <span aria-live="polite" className="tabular min-w-0 flex-1 truncate text-left font-semibold text-white">
                      {displayUsd(currency)}
                    </span>
                    <ChevronDown className={cn('size-3.5 text-muted', pickerOpen && 'rotate-180')} />
                  </button>
                  <button
                    type="button"
                    onClick={() => openDeposit()}
                    className="bz-play grid h-full place-items-center rounded-lg px-3 text-sm font-semibold text-white"
                  >
                    Deposit
                  </button>
                </div>
                {pickerOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setPickerOpen(false)} aria-hidden />
                    <ul className="absolute inset-x-0 z-20 mt-2 overflow-hidden rounded-xl border border-white/10 bg-surface p-1 shadow-xl">
                      {CURRENCIES.map((c) => (
                        <li key={c.code}>
                          <button
                            type="button"
                            aria-pressed={c.code === currency}
                            onClick={() => {
                              setCurrency(c.code)
                              setPickerOpen(false)
                              balanceButton.current?.focus()
                            }}
                            className={cn(
                              'flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-1.5 text-sm hover:bg-elevated',
                              c.code === currency && 'bg-elevated',
                            )}
                          >
                            <span className="flex items-center gap-2 text-muted">
                              <CoinIcon code={c.code} className="size-4" />
                              {c.code}
                            </span>
                            <span className="min-w-0 text-right">
                              <span className="tabular block text-xs font-semibold text-white">{displayUsd(c.code)}</span>
                              <span className="tabular block truncate text-[10px] text-muted">
                                {displayBalance(c.code)} {c.code}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen((v) => !v)
                    setPickerOpen(false)
                  }}
                  aria-label="Account menu"
                  aria-expanded={menuOpen}
                  className="relative size-10 overflow-hidden rounded-full bg-elevated"
                  style={{ boxShadow: `inset 0 0 0 2px ${user.vip.tier.color}` }}
                >
                  <img
                    src={avatarFor(user.username, user.avatar)}
                    alt=""
                    className="size-full object-cover"
                  />
                </button>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} aria-hidden />
                    <div className="absolute right-0 z-20 mt-2 w-56 overflow-hidden rounded-xl border border-white/10 bg-surface py-1 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
                      <div className="border-b border-white/10 px-3.5 py-3">
                        <p className="truncate text-sm font-semibold text-white">{user.username}</p>
                        <p className="text-xs" style={{ color: user.vip.tier.color }}>
                          {user.vip.tier.name}
                        </p>
                      </div>
                      <div className="py-1">
                        {(
                          [
                            { href: '/wallet', label: 'Wallet', Icon: Wallet },
                            { href: '/wallet#transactions', label: 'Transactions', Icon: Receipt },
                            { href: '/bets', label: 'Bet History', Icon: Clock3 },
                            { href: '/vip', label: 'VIP Club', Icon: Crown },
                            { href: '/referral', label: 'Referral', Icon: Gift },
                          ] as const
                        ).map(({ href, label, Icon }) => (
                          <Link
                            key={href}
                            href={href}
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-muted transition-colors hover:bg-elevated hover:text-white"
                          >
                            <Icon className="size-4 shrink-0 opacity-80" aria-hidden />
                            {label}
                          </Link>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false)
                            openWithdraw()
                          }}
                          className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-sm text-muted transition-colors hover:bg-elevated hover:text-white"
                        >
                          <ArrowUpFromLine className="size-4 shrink-0 opacity-80" aria-hidden />
                          Withdraw
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false)
                            openProfile()
                          }}
                          className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-sm text-muted transition-colors hover:bg-elevated hover:text-white"
                        >
                          <UserRound className="size-4 shrink-0 opacity-80" aria-hidden />
                          My Profile
                        </button>
                        <Link
                          href="/fairness"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-muted transition-colors hover:bg-elevated hover:text-white"
                        >
                          <Settings className="size-4 shrink-0 opacity-80" aria-hidden />
                          Global Settings
                        </Link>
                      </div>
                      <div className="border-t border-white/10 py-1">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false)
                            void logout()
                          }}
                          className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-sm text-muted transition-colors hover:bg-elevated hover:text-white"
                        >
                          <LogOut className="size-4 shrink-0 opacity-80" aria-hidden />
                          Log Out
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openAuth('login')}
                className="hidden rounded-xl px-4 py-2 text-sm font-medium text-muted hover:bg-elevated hover:text-white sm:block"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => openAuth('register')}
                className="bz-signup rounded-xl px-5 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                Sign up
              </button>
            </div>
          )}

          {isXmas() && (
            <Link
              href="/bonus"
              aria-label="Christmas bonuses"
              className="xmas-toolbar relative hidden size-10 items-center justify-center overflow-visible rounded-[10px] sm:inline-flex"
            >
              <img src="/img/icon/xmas-gift.svg" alt="" className="relative size-5 object-contain" />
              <img
                src="/img/icon/xmas-snow-frame.svg"
                alt=""
                className="pointer-events-none absolute -top-[8px] left-1/2 h-[17px] w-[44px] -translate-x-1/2 object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.4)]"
              />
            </Link>
          )}

          <button
            type="button"
            onClick={onToggleChat}
            aria-label="Toggle chat"
            aria-pressed={chatOpen}
            className={cn(
              'hidden size-10 place-items-center rounded-xl text-muted hover:bg-elevated hover:text-white md:grid',
              chatOpen && 'text-brand',
            )}
          >
            <MessageSquare className="size-5" />
          </button>
        </div>
      </div>
    </header>
  )
}
