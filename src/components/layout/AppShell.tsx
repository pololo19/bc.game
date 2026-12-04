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
import { Toaster } from '@/components/ui/Toaster'
import { captureReferralFromUrl } from '@/lib/referral-client'
import { restoreCurrency, useSession } from '@/store/session'

export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const refresh = useSession((s) => s.refresh)
  const pathname = usePathname()
  const showFooter = !pathname.startsWith('/game/')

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
    <div className="bz-app flex min-h-dvh">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand focus:p-3 focus:text-white">Skip to content</a>
      <Sidebar
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        collapsed={collapsed}
        onToggleCollapse={toggleCollapsed}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          onMenu={() => setMenuOpen(true)}
          onToggleChat={toggleChat}
          chatOpen={chatOpen}
        />
        <main id="main-content" className="min-w-0 flex-1 pb-20 lg:pb-0">
          {children}
          {showFooter && <Footer />}
        </main>
      </div>

      <ChatPanel open={chatOpen} onClose={toggleChat} />

      <MobileNav onMenu={() => setMenuOpen(true)} onChat={toggleChat} chatOpen={chatOpen} />
      <AuthModal />
      <DepositModal />
      <WithdrawModal />
      <ProfileModal />
      <SpinModal />
      <Toaster />
    </div>
  )
}
