'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ChevronDown,
  Goal,
  HeartHandshake,
  History,
  Menu,
  ShieldCheck,
  Ticket,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react'
import { GameIcon } from '@/components/art/GameIcon'
import { Tooltip } from '@/components/ui/Tooltip'
import { GAMES } from '@/lib/games'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'

interface Props {
  open: boolean
  onClose: () => void
  collapsed: boolean
  onToggleCollapse: () => void
}

function useIsWide(): boolean {
  const [wide, setWide] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(min-width: 64rem)')
    const sync = () => setWide(query.matches)
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])

  return wide
}

function within(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function Sidebar({ open, onClose, collapsed, onToggleCollapse }: Props) {
  const pathname = usePathname()
  const user = useSession((s) => s.user)
  const openSpin = useSession((s) => s.openSpin)
  const openAuth = useSession((s) => s.openAuth)
  const wide = useIsWide()
  const rail = collapsed && wide
  const [casinoOpen, setCasinoOpen] = useState(true)

  function launchSpin() {
    onClose()
    if (!user) openAuth('login')
    else openSpin()
  }

  const row =
    'flex items-center gap-4 rounded-xl px-4 py-2.5 text-sm font-medium text-[#98A7B5] transition-colors hover:bg-[#283548] hover:text-white'
  const group = 'flex flex-col gap-1 rounded-xl bg-[#283548]/30 p-1'

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={onClose} aria-hidden />}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-[244px] shrink-0 flex-col bg-[#0E172A] transition-[width,transform] duration-200',
          'lg:sticky lg:top-0 lg:z-30 lg:h-dvh lg:translate-x-0',
          open ? 'translate-x-0' : 'invisible -translate-x-full lg:visible',
          collapsed && 'lg:w-[62px]',
        )}
      >
        <div className={cn('flex h-header items-center gap-2.5 px-2', collapsed && 'lg:justify-center')}>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            className="hidden size-10 place-items-center rounded-md text-[#98A7B5] hover:bg-[#283548] hover:text-white lg:grid"
          >
            <Menu className="size-[18px]" strokeWidth={2.5} />
          </button>
          <Link href="/" className={cn('hidden items-center sm:flex', collapsed && 'lg:hidden')} onClick={onClose}>
            <img src="/img/logo.png" alt="Home" className="h-[31px] w-[158px] object-contain" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="ml-auto grid size-10 place-items-center rounded-md text-[#98A7B5] hover:bg-[#283548] hover:text-white lg:hidden"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-6">
          <div className={cn('flex flex-col gap-2.5', collapsed && 'lg:hidden')}>
            <button
              type="button"
              onClick={launchSpin}
              className="relative mt-3 flex h-[50px] w-full items-center rounded-[5px] bg-gradient-to-t from-[#00BAE6] to-[#3ec8ef] px-3 shadow-[inset_0_1px_2px_0_#7CE6FF] hover:opacity-90"
            >
              <img src="/img/sidebar/bonus.png" alt="" className="absolute -top-3 left-4 h-[66px] w-[67px] object-contain" />
              <span className="ml-[92px] text-base font-medium text-white">Bonus</span>
            </button>

            <div className="flex gap-1">
              <Link
                href="/leaderboard"
                onClick={onClose}
                className="relative flex h-10 flex-1 items-center rounded-[5px] bg-gradient-to-t from-[#5D00E1] to-[#8b5cf6] px-2 shadow-[inset_0_1px_2px_0_#7C83FF] hover:opacity-90"
              >
                <img src="/img/sidebar/quest.png" alt="" className="absolute left-2 top-0.5 h-9 w-9 object-contain" />
                <span className="ml-auto pr-1 text-[13px] font-semibold text-white">Quest</span>
              </Link>
              <button
                type="button"
                onClick={launchSpin}
                className="relative flex h-10 flex-1 items-center rounded-[5px] bg-gradient-to-t from-[#5D00E1] to-[#8b5cf6] px-2 shadow-[inset_0_1px_2px_0_#7C83FF] hover:opacity-90"
              >
                <img src="/img/sidebar/spin.png" alt="" className="absolute left-2 top-1 h-[34px] w-[34px] object-contain" />
                <span className="ml-auto pr-1 text-[13px] font-semibold text-white">Spin</span>
              </button>
            </div>

            <Link href="/leaderboard" onClick={onClose} className="block">
              <img src="/img/tournament/sidebar.png" alt="Bonenza Masters" className="w-full rounded-[3px] object-contain" />
            </Link>

            {user && (
              <Link href="/referral" onClick={onClose} className="block">
                <img src="/img/refer.png" alt="Refer a friend and earn" className="w-full rounded-md object-contain" />
              </Link>
            )}

            <div className={group}>
              <div className={cn(row, 'p-0 pr-1', within(pathname, '/casino') && 'bg-[#283548] text-white')}>
                <Link href="/casino" onClick={onClose} className="flex min-w-0 flex-1 items-center gap-4 px-4 py-2.5">
                  <img src="/img/header/casino.png" alt="" className="size-5 object-contain" />
                  <span>Casino</span>
                </Link>
                <button
                  type="button"
                  aria-expanded={casinoOpen}
                  aria-label="Show original games"
                  onClick={() => setCasinoOpen((v) => !v)}
                  className="grid size-8 place-items-center rounded-md hover:bg-white/10"
                >
                  <ChevronDown className={cn('size-4 transition-transform', casinoOpen && 'rotate-180')} />
                </button>
              </div>
              {casinoOpen && (
                <div className="mb-1 ml-5 flex flex-col border-l border-white/10 pl-2">
                  {GAMES.map((game) => (
                    <Link
                      key={game.slug}
                      href={`/game/${game.slug}`}
                      onClick={onClose}
                      aria-current={pathname === `/game/${game.slug}` ? 'page' : undefined}
                      className={cn(
                        'flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-[#98A7B5] hover:bg-[#283548] hover:text-white',
                        pathname === `/game/${game.slug}` && 'bg-[#283548] text-white',
                      )}
                    >
                      <GameIcon slug={game.slug} className="size-5 shrink-0" />
                      {game.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className={group}>
              <SideLink href="/sports" label="Sports" pathname={pathname} onClick={onClose} icon={<Goal className="size-5" />} />
              <SideLink href="/lottery" label="Lottery" pathname={pathname} onClick={onClose} icon={<Ticket className="size-5" />} />
              <SideLink href="/predictions" label="Up & Down" pathname={pathname} onClick={onClose} icon={<TrendingUp className="size-5" />} />
            </div>

            <div className={group}>
              <SideLink href="/vip" label="VIP Club" pathname={pathname} onClick={onClose} icon={<img src="/img/vip.png" alt="" className="size-5 object-contain" />} />
              <SideLink href="/wallet" label="Wallet" pathname={pathname} onClick={onClose} icon={<Wallet className="size-5" />} />
              <SideLink href="/bets" label="My Bets" pathname={pathname} onClick={onClose} icon={<History className="size-5" />} />
              <SideLink href="/fairness" label="Provably Fair" pathname={pathname} onClick={onClose} icon={<ShieldCheck className="size-5" />} />
              <SideLink href="/responsible" label="Responsible Gambling" pathname={pathname} onClick={onClose} icon={<HeartHandshake className="size-5" />} />
            </div>
          </div>

          <div className={cn('hidden flex-col items-center gap-1', collapsed && 'lg:flex')}>
            <Tooltip label="Bonus" disabled={!rail}>
              <button
                type="button"
                aria-label="Bonus"
                onClick={launchSpin}
                className="grid size-11 place-items-center rounded-lg text-[#98A7B5] hover:bg-[#283548] hover:text-white"
              >
                <img src="/img/sidebar/bonus.png" alt="" className="size-7 object-contain" />
              </button>
            </Tooltip>
            <RailLink href="/leaderboard" label="Quest" onClick={onClose} rail={rail}>
              <img src="/img/sidebar/quest.png" alt="" className="size-7 object-contain" />
            </RailLink>
            <Tooltip label="Spin" disabled={!rail}>
              <button
                type="button"
                aria-label="Spin"
                onClick={launchSpin}
                className="grid size-11 place-items-center rounded-lg text-[#98A7B5] hover:bg-[#283548] hover:text-white"
              >
                <img src="/img/sidebar/spin.png" alt="" className="size-7 object-contain" />
              </button>
            </Tooltip>
            <RailLink href="/casino" label="Casino" onClick={onClose} rail={rail}>
              <img src="/img/header/casino.png" alt="" className="size-6 object-contain" />
            </RailLink>
            {GAMES.map((game) => (
              <RailLink key={game.slug} href={`/game/${game.slug}`} label={game.name} onClick={onClose} rail={rail}>
                <GameIcon slug={game.slug} className="size-5" />
              </RailLink>
            ))}
            <RailLink href="/sports" label="Sports" onClick={onClose} rail={rail}>
              <Goal className="size-5" />
            </RailLink>
            <RailLink href="/predictions" label="Up & Down" onClick={onClose} rail={rail}>
              <TrendingUp className="size-5" />
            </RailLink>
            <RailLink href="/wallet" label="Wallet" onClick={onClose} rail={rail}>
              <Wallet className="size-5" />
            </RailLink>
          </div>
        </div>

      </aside>
    </>
  )
}

function SideLink({
  href,
  label,
  pathname,
  onClick,
  icon,
}: {
  href: string
  label: string
  pathname: string
  onClick: () => void
  icon: ReactNode
}) {
  const on = within(pathname, href)
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={on ? 'page' : undefined}
      className={cn(
        'flex items-center gap-4 rounded-xl px-4 py-2.5 text-sm font-medium text-[#98A7B5] hover:bg-[#283548] hover:text-white',
        on && 'bg-[#283548] text-white',
      )}
    >
      <span className="grid size-5 place-items-center">{icon}</span>
      {label}
    </Link>
  )
}

function RailLink({
  href,
  label,
  onClick,
  rail,
  children,
}: {
  href: string
  label: string
  onClick: () => void
  rail: boolean
  children: ReactNode
}) {
  return (
    <Tooltip label={label} disabled={!rail}>
      <Link
        href={href}
        aria-label={label}
        onClick={onClick}
        className="grid size-11 place-items-center rounded-lg text-[#98A7B5] hover:bg-[#283548] hover:text-white"
      >
        {children}
      </Link>
    </Tooltip>
  )
}
