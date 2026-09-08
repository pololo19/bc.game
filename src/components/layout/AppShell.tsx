'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { Sidebar } from './Sidebar'
import { MobileNav } from './MobileNav'
import { TopBar } from './TopBar'
import { ChatPanel } from './ChatPanel'
import { AuthModal } from '@/components/shared/AuthModal'
import { Toaster } from '@/components/ui/Toaster'
import { restoreCurrency, useSession } from '@/store/session'
import { restoreTheme } from '@/store/theme'

export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const refresh = useSession((s) => s.refresh)

  useEffect(() => {
    restoreCurrency()
    // The <head> script has already painted data-theme from storage; this pulls
    // the store into line with it after hydration. Idempotent — ThemeToggle
    // makes the same call on mount, and whichever runs first wins identically.
    restoreTheme()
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
    <div className="flex min-h-dvh">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand focus:p-3 focus:text-black">Skip to content</a>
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
        <main id="main-content" className="min-w-0 flex-1 pb-20 lg:pb-0">{children}</main>
      </div>

      <ChatPanel open={chatOpen} onClose={toggleChat} />

      <MobileNav onMenu={() => setMenuOpen(true)} onChat={toggleChat} chatOpen={chatOpen} />
      <AuthModal />
      <Toaster />
    </div>
  )
}
