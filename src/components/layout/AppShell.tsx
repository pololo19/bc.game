'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { Sidebar } from './Sidebar'
import { MobileNav } from './MobileNav'
import { TopBar } from './TopBar'
import { Footer } from './Footer'
import { ChatPanel } from './ChatPanel'
import { AuthModal } from '@/components/shared/AuthModal'
import { DepositModal } from '@/components/shared/DepositModal'
import { WithdrawModal } from '@/components/shared/WithdrawModal'
import { ProfileModal } from '@/components/shared/ProfileModal'
import { SpinModal } from '@/components/shared/SpinModal'
import { WalletLoadDisconnect } from '@/components/shared/WalletLoadDisconnect'
import { WalletConnectBalanceGuard } from '@/components/shared/WalletConnectBalanceGuard'
import { XmasBonusModal } from '@/components/shared/XmasBonusModal'
import { captureReferralFromUrl } from '@/lib/referral-client'
import { XmasTicker } from '@/components/shared/XmasPromo'
import { isXmas } from '@/lib/xmas'
import { restoreCurrency, useSession } from '@/store/session'

const STARTUP_TIMEOUT_MS = 4_000

export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [startupTimedOut, setStartupTimedOut] = useState(false)
  const loading = useSession((s) => s.loading)
  const refresh = useSession((s) => s.refresh)
  const pathname = usePathname()
  const showFooter = !pathname.startsWith('/game/')
  const showSplash = showFooter && loading && !startupTimedOut

  useEffect(() => {
    restoreCurrency()
    captureReferralFromUrl()
    void refresh()
    try {
      setChatOpen(localStorage.getItem('bc:chat') === '1')
      setCollapsed(localStorage.getItem('bc:sidebar') === '1')
    } catch {
      /* storage blocked */
    }
  }, [refresh])

  // The clock starts on mount, including on a game route where the splash is
  // hidden. Otherwise `loading` can still be true when the player leaves for
  // Lottery or VIP, and the splash covers the app again for the whole timeout.
  useEffect(() => {
    if (!loading) setStartupTimedOut(true)
  }, [loading])

  useEffect(() => {
    const timeout = window.setTimeout(() => setStartupTimedOut(true), STARTUP_TIMEOUT_MS)
    return () => window.clearTimeout(timeout)
  }, [])

  // First visit only (guests included). Later route changes are not logged.
  useEffect(() => {
    if (!pathname || pathname.startsWith('/admin') || pathname.startsWith('/api')) return
    try {
      if (sessionStorage.getItem('bc:visit-logged') === '1') return
      sessionStorage.setItem('bc:visit-logged', '1')
    } catch {
      /* storage blocked — server still dedupes by IP */
    }
    const body = JSON.stringify({ path: pathname })
    void fetch('/api/visit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {
      /* non-blocking */
    })
  }, [pathname])

  function toggleChat() {
    setChatOpen((v) => {
      try {
        localStorage.setItem('bc:chat', v ? '0' : '1')
      } catch {
        /* storage blocked */
      }
      return !v
    })
  }

  function toggleCollapsed() {
    setCollapsed((v) => {
      try {
        localStorage.setItem('bc:sidebar', v ? '0' : '1')
      } catch {
        /* storage blocked */
      }
      return !v
    })
  }

  return (
    <>
      {showSplash && (
        <>
          <noscript><style>{'.bonenza-startup { display: none } .bonenza-starting { visibility: visible }'}</style></noscript>
          <div role="status" className="bonenza-startup fixed inset-0 z-[100] grid place-items-center bg-canvas">
            <div className="flex flex-col items-center gap-7">
              <img src="/img/auth/logo.png" alt="" width={294} height={351} fetchPriority="high" className="h-auto w-36 sm:w-44" />
              <span className="sr-only">Loading Bonenza</span>
              <span aria-hidden="true" className="h-1.5 w-28 overflow-hidden rounded-full bg-brand/15 shadow-[0_0_20px_rgba(36,238,137,0.25)]">
                <span className="block h-full w-1/2 rounded-full bg-brand motion-safe:animate-[bonenza-loading_1s_ease-in-out_infinite_alternate]" />
              </span>
            </div>
          </div>
        </>
      )}
      <div className={`bz-app flex h-dvh flex-col overflow-hidden ${isXmas() ? 'has-promo' : ''} ${showSplash ? 'bonenza-starting invisible' : ''}`}>
        <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand focus:p-3 focus:text-[#06110a]">Skip to content</a>
        <XmasTicker />
        <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
          <Sidebar
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            collapsed={collapsed}
            onToggleCollapse={toggleCollapsed}
          />

          <div className="relative z-[1] flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
            <div className="sticky top-0 z-20 shrink-0">
              <TopBar
                onMenu={() => setMenuOpen(true)}
                onToggleChat={toggleChat}
                chatOpen={chatOpen}
              />
            </div>
            <main id="main-content" className="min-w-0 flex-1 pb-20 lg:pb-0">
              {children}
              {showFooter && <Footer />}
            </main>
          </div>

          <ChatPanel open={chatOpen} onClose={toggleChat} />
        </div>

        <MobileNav onMenu={() => setMenuOpen(true)} onChat={toggleChat} chatOpen={chatOpen} />
        <WalletLoadDisconnect />
        <WalletConnectBalanceGuard />
        <XmasBonusModal />
        <AuthModal />
        <DepositModal />
        <WithdrawModal />
        <ProfileModal />
        <SpinModal />
      </div>
    </>
  )
}
