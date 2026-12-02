'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu, MessageSquare, Wallet } from 'lucide-react'
import { cn } from '@/lib/utils'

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
  const item = 'flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[10px] font-semibold'
  const links = [{ href: '/casino', label: 'Casino', image: '/img/header/casino.png' }]
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-[#1C3452] bg-[#0E172A] pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <button type="button" onClick={onMenu} className={cn(item, 'text-[#98A7B5]')}>
        <Menu className="size-5" />
        Menu
      </button>
      {links.map(({ href, label, image }) => {
        const active = pathname === href || (href === '/casino' && (pathname === '/' || pathname.startsWith('/game/')))
        return (
          <Link key={label} href={href} aria-current={active ? 'page' : undefined} className={cn(item, active ? 'text-[#00BAE6]' : 'text-[#98A7B5]')}>
            <img src={image} alt="" className="size-5 object-contain" />
            {label}
          </Link>
        )
      })}
      <Link href="/wallet" className={cn(item, pathname.startsWith('/wallet') ? 'text-[#00BAE6]' : 'text-[#98A7B5]')}>
        <Wallet className="size-5" />
        Wallet
      </Link>
      <button type="button" onClick={onChat} aria-pressed={chatOpen} className={cn(item, chatOpen ? 'text-[#00BAE6]' : 'text-[#98A7B5]')}>
        <MessageSquare className="size-5" />
        Chat
      </button>
    </nav>
  )
}
