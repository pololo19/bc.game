'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronDown, Gift, LogOut, MessageSquare, Menu, User } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { CoinIcon } from '@/components/art/Icons'
import { CURRENCIES } from '@/lib/currencies'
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
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    /*
      THE BAR spans the full width of the window — border, blur and background
      all read edge to edge. The ROW inside it does not: every page body below
      is `mx-auto max-w-7xl p-4 sm:p-6` (see app/page.tsx and friends), so a row
      that instead ran flex-1-to-the-edge put the button cluster well past the
      right edge of the content on anything wider than that column, with a dead
      gap between them. Mirroring the same `mx-auto max-w-7xl px-4 sm:px-6` here
      is what lines the avatar up over the content's own right edge instead.
    */
    <header className="sticky top-0 z-20 border-b border-line-soft bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-header w-full max-w-7xl items-center gap-2 px-4 sm:px-6">
        <button
          onClick={onMenu}
          aria-label="Open menu"
          className={cn(TILE, 'lg:hidden')}
        >
          <Menu className="size-5" aria-hidden />
        </button>

        <div className="flex-1" />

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
            <div className="relative">
              <div className="flex h-9 items-center gap-1 rounded-lg bg-elevated p-1 sm:h-10">
                <button
                  onClick={() => setPickerOpen((v) => !v)}
                  aria-expanded={pickerOpen}
                  aria-label={`Balance ${balances[currency] ?? '0'} ${currency}. Change currency`}
                  className="flex h-full items-center gap-1.5 rounded-md px-2 text-sm transition-colors hover:brightness-110 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-brand"
                >
                  <CoinIcon code={currency} className="size-4" />
                  <span className="tabular font-semibold text-ink">{balances[currency] ?? '0'}</span>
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
                            <CoinIcon code={c.code} className="size-4" />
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
