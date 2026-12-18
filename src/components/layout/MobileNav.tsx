'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Compass, Gift, Menu, MessageSquare, Wallet } from 'lucide-react'
import { CasinoIcon } from '@/components/art/GameIcon'
import { cn } from '@/lib/utils'
import { isXmas } from '@/lib/xmas'

export function MobileNav({
  onMenu,
  onChat,
  chatOpen,
}: {
  onMenu: () => void
  onChat: () => void
  chatOpen: boolean
}) {
  const pathname = usePathname()
  const item = 'flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-semibold tracking-wide'
  const active = 'text-brand'
  const idle = 'text-muted'

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-white/8 bg-[#0b0e11]/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
    >
      <button type="button" onClick={onMenu} className={cn(item, idle)}>
        <Menu className="size-5" />
        Menu
      </button>
      <Link
        href="/"
        aria-current={pathname === '/' ? 'page' : undefined}
        className={cn(item, pathname === '/' ? active : idle)}
      >
        <Compass className="size-5" />
        Explore
      </Link>
      <Link
        href="/casino"
        aria-current={pathname === '/casino' || pathname.startsWith('/game/') ? 'page' : undefined}
        className={cn(item, pathname === '/casino' || pathname.startsWith('/game/') ? active : idle)}
      >
        <CasinoIcon className="size-5" />
        Casino
      </Link>
      {isXmas() ? (
        <Link href="/bonus" className={cn(item, pathname.startsWith('/bonus') ? 'text-[#e8c36a]' : 'text-[#d4af37]')}>
          <span className="relative">
            <Gift className="size-5" />
            <span className="absolute -right-1 -top-1 size-2 rounded-full bg-[#ef4444]" />
          </span>
          Xmas
        </Link>
      ) : (
        <Link href="/wallet" className={cn(item, pathname.startsWith('/wallet') ? active : idle)}>
          <Wallet className="size-5" />
          Wallet
        </Link>
      )}
      <button type="button" onClick={onChat} aria-pressed={chatOpen} className={cn(item, chatOpen ? active : idle)}>
        <MessageSquare className="size-5" />
        Chat
      </button>
    </nav>
  )
}
