'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu, LayoutGrid, Goal, Wallet, MessageSquare } from 'lucide-react'
import { cn } from '@/lib/utils'

export function MobileNav({ onMenu, onChat, chatOpen }: { onMenu: () => void; onChat: () => void; chatOpen: boolean }) {
  const pathname = usePathname()
  const item = 'flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[10px] font-semibold'
  return <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] shadow-lg lg:hidden">
    <button onClick={onMenu} className={cn(item,'text-muted')}><Menu className="size-5" />Menu</button>
    {[{href:'/casino',label:'Casino',icon:LayoutGrid},{href:'/sports',label:'Sports',icon:Goal},{href:'/wallet',label:'Wallet',icon:Wallet}].map(({href,label,icon:Icon})=>{const active=pathname===href || (href==='/casino' && (pathname==='/' || pathname.startsWith('/game/')));return <Link key={href} href={href} aria-current={active?'page':undefined} className={cn(item,active?'text-brand':'text-muted')}><Icon className="size-5" />{label}</Link>})}
    <button onClick={onChat} aria-pressed={chatOpen} className={cn(item,chatOpen?'text-brand':'text-muted')}><MessageSquare className="size-5" />Chat</button>
  </nav>
}
