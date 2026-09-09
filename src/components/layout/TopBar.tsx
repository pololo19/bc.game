'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, Gift, LogOut, MessageSquare, Menu, User } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { CoinIcon } from '@/components/art/Icons'
import { CURRENCIES, fromMinor, toMinor } from '@/lib/currencies'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'

interface Props {
  onMenu: () => void
  onToggleChat: () => void
  chatOpen: boolean
}

/**
 * Every control in the header is the SAME tile: one size, one ground, no border.
 * That is what makes the reference's bar read as a row of chips with a single
 * bright action in it — the green Deposit button is the only thing carrying
 * colour, so it is the only thing the eye is pulled to.
 */
const TILE =
  'grid size-9 shrink-0 place-items-center rounded-lg bg-elevated text-muted transition-colors ' +
  'hover:text-ink hover:brightness-110 ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:size-10'

/** The chat toggle, which the header carries signed in or out. */
function ChatTile({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      aria-label="Toggle chat"
      aria-pressed={open}
      className={cn(TILE, 'hidden md:grid', open && 'text-brand')}
    >
      <MessageSquare className="size-[18px]" aria-hidden />
    </button>
  )
}

export function TopBar({ onMenu, onToggleChat, chatOpen }: Props) {
  const { user, balances, currency, setCurrency, openAuth, logout, loading } = useSession()
  const [pickerOpen, setPickerOpen] = useState(false)
  const balanceButton = useRef<HTMLButtonElement>(null)
  const displayBalance = (code: string) => fromMinor(toMinor(balances[code] ?? '0'), code)
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    // Match the game container width and padding so account actions align with its right edge.
    <header className="sticky top-0 z-20 border-b border-line-soft bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-header w-full max-w-7xl items-center justify-end gap-2 px-4 sm:px-6">
        <button
          onClick={onMenu}
          aria-label="Open menu"
          className={cn(TILE, 'lg:hidden')}
        >
          <Menu className="size-5" aria-hidden />
        </button>

        <Link href="/" className="mr-auto text-lg font-black tracking-tight md:hidden">LUCK<span className="text-brand">Y</span></Link>

        {loading ? (
          <div className="h-9 w-40 animate-pulse rounded-lg bg-elevated sm:h-10" />
        ) : user ? (
          <>
            {/*
              THE WALLET PILL. Balance and the deposit action share ONE tile the
              way the reference has them: the picker is the dark half, Deposit the
              bright half, and the `p-1` inset is what makes the green read as a
              button sitting inside the pill rather than welded to its edge.
            */}
            <div className="relative w-56 max-w-[calc(100vw-7rem)] shrink-0" onKeyDown={(event) => {
              if (event.key === 'Escape' && pickerOpen) {
                setPickerOpen(false)
                balanceButton.current?.focus()
              }
            }}>
              <div className="flex h-9 items-center gap-1 rounded-lg bg-elevated p-1 sm:h-10">
                <button
                  ref={balanceButton}
                  type="button"
                  aria-controls="header-currency-picker"
                  onClick={() => { setPickerOpen((v) => !v); setMenuOpen(false) }}
                  aria-expanded={pickerOpen}
                  aria-label={`Balance ${balances[currency] ?? '0'} ${currency}. Change currency`}
                  className="flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 text-sm transition-colors hover:brightness-110 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-brand"
                >
                  <CoinIcon code={currency} className="size-4" />
                  <span className="tabular min-w-0 flex-1 truncate text-left font-semibold text-ink">{displayBalance(currency)}</span>
                  <ChevronDown
                    className={cn(
                      'size-3.5 text-faint transition-transform',
                      pickerOpen && 'rotate-180',
                    )}
                    aria-hidden
                  />
                </button>
                <Link
                  href="/wallet"
                  className="grid h-full place-items-center rounded-md bg-brand px-3 text-sm font-bold text-black transition-colors hover:bg-brand/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  Deposit
                </Link>
              </div>

              {pickerOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setPickerOpen(false)}
                    aria-hidden
                  />
                  <ul id="header-currency-picker" aria-label="Select balance currency" className="panel animate-rise absolute inset-x-0 z-20 mt-2 w-full overflow-hidden p-1 shadow-xl">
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
                            'flex h-9 w-full items-center justify-between gap-3 rounded-md px-3 text-sm transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand',
                            c.code === currency && 'bg-elevated',
                          )}
                        >
                          <span className="flex items-center gap-2">
                            <CoinIcon code={c.code} className="size-4" />
                            <span className="text-muted">{c.code}</span>
                          </span>
                          <span className="tabular text-xs font-semibold text-ink">{displayBalance(c.code)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            {/* Rewards. The reference's gift tile, pointed at the page that
                actually pays one — rakeback and the tier ladder. */}
            <Link href="/vip" aria-label="Rewards and rakeback" className={TILE}>
              <Gift className="size-[18px]" aria-hidden />
            </Link>

            <ChatTile open={chatOpen} onToggle={onToggleChat} />

            <div className="relative">
              {/*
                A circle, not a square: the account is a person, and the reference
                breaks the row of tiles at exactly this point for the same reason.
                The ring is the VIP tier's own colour — real data, not decoration.
              */}
              <button
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Account menu"
                aria-expanded={menuOpen}
                className="grid size-9 shrink-0 place-items-center rounded-full bg-elevated text-sm font-bold text-ink uppercase transition-colors hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:size-10"
                style={{ boxShadow: `inset 0 0 0 2px ${user.vip.tier.color}` }}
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
            <ChatTile open={chatOpen} onToggle={onToggleChat} />
          </div>
        )}
      </div>
    </header>
  )
}
