'use client'

import { useEffect, useState, type ReactElement, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ChevronDown,
  ChevronRight,
  Crown,
  Flame,
  Goal,
  HeartHandshake,
  History,
  LayoutGrid,
  Menu,
  ShieldCheck,
  Ticket,
  TrendingUp,
  Trophy,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import { BrandMark, CoinIcon, FlagIcon } from '@/components/art/Icons'
import { Badge } from '@/components/ui/Badge'
import { Tooltip } from '@/components/ui/Tooltip'
import { ThemeToggle } from './ThemeToggle'
import { GameIcon } from '@/components/art/GameIcon'
import { GAMES } from '@/lib/games'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'

/* -------------------------------------------------------------------------- */
/*  Nav model                                                                  */
/* -------------------------------------------------------------------------- */

interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  /** Promotes the row: label painted brand green + a pill on the right. */
  badge?: string
  /**
   * Marks the row that owns the Originals list. The games hang off Casino
   * because they are what the casino *contains*, not a sibling category, so
   * the row is both a destination and a disclosure. Exactly one row carries
   * it — see the `item.games` branch in `Sidebar`.
   */
  games?: true
}

/** The head of an expandable section: the row that carries the chevron. */
interface DisclosureHead {
  id: string
  label: string
  icon: LucideIcon
  badge?: string
}

/** A row nested under a disclosure. Deliberately icon-less — see `SubRow`. */
interface NavChild {
  href: string
  label: string
}

interface NavSection extends DisclosureHead {
  /**
   * Non-empty by type, because the collapsed rail has no room for a nested list
   * and folds the whole section down to `children[0]` — the section's primary
   * destination. A tuple makes that indexing total instead of a `!` or a
   * fallback branch that could never be reached.
   */
  children: readonly [NavChild, ...NavChild[]]
}

/**
 * Each group renders as its own rounded card. The array order IS the screen
 * order, so adding a section is a one-line change. `kind` keeps the expandable
 * blocks in the same declarative list instead of being special-cased into the
 * JSX — the discriminated union means TS still checks each shape.
 *
 * Both kinds share one disclosure implementation: the Casino row and the three
 * verticals all expand through `Disclosure`, differing only in where their
 * children come from (the GAMES registry vs. a literal list) and in what
 * stands in for them on the 4rem rail — see `Disclosure`.
 *
 * Every href below is a real route — the casino pages that were already here
 * plus the five the three verticals ship (`/sports`, `/sports/bets`,
 * `/predictions`, `/lottery`, `/lottery/tickets`). There are no dead links, so
 * nothing here should grow a href before the page behind it exists.
 */
type NavGroup =
  | { id: string; kind: 'links'; items: NavItem[] }
  | { id: string; kind: 'sections'; sections: NavSection[] }

const GROUPS: NavGroup[] = [
  {
    id: 'browse',
    kind: 'links',
    items: [
      { href: '/', label: 'Lobby', icon: Flame },
      { href: '/casino', label: 'Casino', icon: LayoutGrid, games: true },
      { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
    ],
  },
  {
    id: 'verticals',
    kind: 'sections',
    sections: [
      {
        id: 'sports',
        label: 'Sports',
        // Trophy is already the Leaderboard row's glyph; Goal keeps the rail
        // unambiguous, where the icon is the only thing identifying a section.
        icon: Goal,
        children: [
          { href: '/sports', label: 'All Events' },
          { href: '/sports/bets', label: 'My Bets' },
        ],
      },
      {
        id: 'predictions',
        label: 'Predictions',
        icon: TrendingUp,
        badge: 'New',
        children: [{ href: '/predictions', label: 'Up / Down' }],
      },
      {
        id: 'lottery',
        label: 'Lottery',
        icon: Ticket,
        children: [
          { href: '/lottery', label: 'Play' },
          { href: '/lottery/tickets', label: 'My Tickets' },
        ],
      },
    ],
  },
  {
    id: 'account',
    kind: 'links',
    items: [
      { href: '/vip', label: 'VIP Club', icon: Crown, badge: 'New' },
      { href: '/wallet', label: 'Wallet', icon: Wallet },
      { href: '/bets', label: 'My Bets', icon: History },
      { href: '/fairness', label: 'Provably Fair', icon: ShieldCheck },
      { href: '/responsible', label: 'Responsible Gambling', icon: HeartHandshake },
    ],
  },
]

/**
 * The Casino row's disclosure id. A `NavSection` carries its own `id`, but the
 * Casino row is a `NavItem` — a link first — so the key its open/closed state
 * is stored under is named once here instead of as a literal in three places.
 */
const CASINO_SECTION = 'casino'

/* -------------------------------------------------------------------------- */
/*  Shared row styling                                                         */
/* -------------------------------------------------------------------------- */

/** The card each group sits in. Surface-on-base so the blocks read as cards in both themes. */
const CARD = 'space-y-0.5 rounded-xl border border-line-soft bg-surface p-1'

/**
 * One nav row. Horizontal padding is deliberately NOT set here: the caller owns
 * it, because a rail override has to cancel the *same* padding longhands it is
 * fighting (`px-*` beats `pl-*` in Tailwind's emit order, so mixing families
 * would silently lose the centring on the indented game rows).
 */
function rowBase(active: boolean, collapsed: boolean) {
  return cn(
    'flex items-center gap-3 rounded-lg py-2 text-sm font-medium transition-colors',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
    active ? 'bg-elevated text-ink shadow-[inset_3px_0_var(--color-brand)]' : 'text-muted hover:bg-elevated/60 hover:text-ink',
    collapsed && 'lg:justify-center',
  )
}

/**
 * Labels collapse to `sr-only`, never `hidden`: an icon-only rail row still has
 * to expose an accessible name, and `display: none` would strip it from the
 * a11y tree. `sr-only` is out of flow, so it costs no layout either.
 */
function labelClasses(collapsed: boolean, extra?: string) {
  return cn('min-w-0 flex-1 truncate text-left', extra, collapsed && 'lg:sr-only')
}

/* -------------------------------------------------------------------------- */
/*  Rows                                                                       */
/* -------------------------------------------------------------------------- */

interface RowContext {
  collapsed: boolean
  /** Tooltips are armed only on a real desktop rail — see `useIsWide` below. */
  tips: boolean
  onNavigate: () => void
}

function NavRow({
  item,
  active,
  ctx,
}: {
  item: NavItem
  active: boolean
  ctx: RowContext
}): ReactElement {
  const { collapsed, tips, onNavigate } = ctx

  return (
    // The rail has no room for the badge text, so it rides along in the tooltip.
    <Tooltip label={item.badge ? `${item.label} · ${item.badge}` : item.label} disabled={!tips}>
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? 'page' : undefined}
        className={cn(rowBase(active, collapsed), 'px-2.5', collapsed && 'lg:px-0')}
      >
        <span className="relative shrink-0">
          <item.icon
            className={cn('size-4 shrink-0', collapsed && 'lg:size-5', active && 'text-brand')}
            aria-hidden
          />
          {/* Badge text can't fit on the rail; a dot keeps the row flagged. */}
          {item.badge && collapsed && (
            <span
              className="absolute -top-0.5 -right-0.5 hidden size-1.5 rounded-full bg-brand lg:block"
              aria-hidden
            />
          )}
        </span>

        <span className={labelClasses(collapsed, item.badge && 'text-brand')}>{item.label}</span>

        {item.badge && (
          <Badge className={cn('shrink-0', collapsed && 'lg:hidden')}>{item.badge}</Badge>
        )}
      </Link>
    </Tooltip>
  )
}

function GameRow({
  game,
  active,
  ctx,
}: {
  game: (typeof GAMES)[number]
  active: boolean
  ctx: RowContext
}): ReactElement {
  const { collapsed, tips, onNavigate } = ctx

  return (
    <Tooltip label={game.name} disabled={!tips}>
      <Link
        href={`/game/${game.slug}`}
        onClick={onNavigate}
        aria-current={active ? 'page' : undefined}
        className={cn(
          rowBase(active, collapsed),
          // Indented under the disclosure when expanded, centred on the rail.
          'pr-2.5 pl-8',
          collapsed && 'lg:pr-0 lg:pl-0',
        )}
      >
        {/*
         * The glyph is the game's only identifier on the rail, so it carries the
         * game's accent colour rather than inheriting the row's text colour.
         * Dimmed slightly when inactive so the active row still stands out;
         * both values derive from `game.accent` — nothing random or time-based.
         */}
        <GameIcon
          slug={game.slug}
          className={cn('size-4 shrink-0 transition-opacity', !active && 'opacity-75')}
          style={{ color: game.accent }}
        />
        <span className={labelClasses(collapsed)}>{game.name}</span>
      </Link>
    </Tooltip>
  )
}

/**
 * A text-only child row. Sub rows never appear on the rail — a section folds to
 * its parent icon there — so this takes no `collapsed` treatment and needs no
 * tooltip: `rowBase(active, false)` keeps it left-aligned even when a collapse
 * persisted from desktop is still `true` inside the full-width mobile drawer.
 *
 * The dot sits in a `size-4` box so its label starts on exactly the same x as a
 * GameRow's, which is what makes the two kinds of nested list line up.
 */
function SubRow({
  child,
  active,
  onNavigate,
}: {
  child: NavChild
  active: boolean
  onNavigate: () => void
}): ReactElement {
  return (
    <Link
      href={child.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(rowBase(active, false), 'pr-2.5 pl-8')}
    >
      <span className="flex size-4 shrink-0 items-center justify-center" aria-hidden>
        <span
          className={cn(
            'size-1.5 rounded-full transition-colors',
            active ? 'bg-brand' : 'bg-current opacity-40',
          )}
        />
      </span>
      <span className={labelClasses(false)}>{child.label}</span>
    </Link>
  )
}

/**
 * The one expandable-section mechanism in this file: header row, rotating
 * chevron, and the nested list. Callers pass the child rows, so Casino, Sports,
 * Predictions and Lottery all run through this rather than four copies of the
 * same markup.
 *
 * It has no rail form: 4rem fits no nested list and no chevron, so the whole
 * thing hides at `lg` when collapsed and each caller renders its own stand-in
 * there — Casino a link plus the games promoted to top-level icons (every game
 * has a distinct glyph), the verticals a single icon pointing at their primary
 * child (theirs are generic words like "My Bets" that would be indistinguishable
 * as bare icons). Both stand-ins are chosen in JS; see the `rail` branches.
 */
function Disclosure({
  head,
  open,
  onToggle,
  collapsed,
  children,
}: {
  head: DisclosureHead
  open: boolean
  onToggle: () => void
  collapsed: boolean
  children: ReactNode
}): ReactElement {
  const listId = `${head.id}-list`

  return (
    <>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={listId}
        className={cn(
          rowBase(false, false),
          'w-full px-2.5',
          // No room for a nested list on the rail; the caller decides what
          // stands in for the section there.
          collapsed && 'lg:hidden',
        )}
      >
        <head.icon className="size-4 shrink-0" aria-hidden />
        <span className={cn('min-w-0 flex-1 truncate text-left', head.badge && 'text-brand')}>
          {head.label}
        </span>
        {head.badge && <Badge className="shrink-0">{head.badge}</Badge>}
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-faint transition-transform duration-200',
            open && 'rotate-180',
          )}
          aria-hidden
        />
      </button>

      {/*
       * The `lg:hidden` matches the header's, so the disclosure vanishes as a
       * unit on the rail rather than leaving an indented orphan list behind it.
       * It also covers the pre-hydration frame, where `rail` is still false and
       * this renders even for a collapsed desktop session.
       */}
      <ul
        id={listId}
        className={cn('space-y-0.5', !open && 'hidden', collapsed && 'lg:hidden')}
      >
        {children}
      </ul>
    </>
  )
}

/* -------------------------------------------------------------------------- */
/*  Sidebar                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Segment-aware prefix test, so a future `/sports/event/123` still counts as
 * being inside the Sports section without `/sports` also matching `/sportsbook`.
 */
function within(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

interface Props {
  open: boolean
  onClose: () => void
  collapsed: boolean
  onToggleCollapse: () => void
}

/**
 * `collapsed` is a desktop-only affordance — a 4rem drawer would be unusable on
 * a phone — so every collapse rule below is behind an `lg:` variant and the
 * mobile overlay always renders at its full 15rem.
 *
 * But `collapsed` is a JS boolean, not a media query: a collapse persisted from
 * a desktop session is still `true` when the same profile opens the mobile
 * drawer. Anything that can't be expressed as an `lg:` class — chiefly arming
 * the tooltips — therefore needs the breakpoint as data, which is what this
 * hook provides. `matchMedia` is read inside an effect and never during render,
 * so SSR and the first client render agree and hydration stays clean.
 */
function useIsWide(): boolean {
  const [wide, setWide] = useState(false)

  useEffect(() => {
    // 64rem is Tailwind's `lg`; using rem (not px) keeps it exact under a
    // user-adjusted root font size, so JS and CSS never disagree.
    const query = window.matchMedia('(min-width: 64rem)')
    const sync = () => setWide(query.matches)
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])

  return wide
}

export function Sidebar({ open, onClose, collapsed, onToggleCollapse }: Props) {
  const pathname = usePathname()
  const currency = useSession((s) => s.currency)
  /**
   * Only sections the user has actually clicked land here; everything else
   * falls back to a computed default (Casino open, a vertical open when the
   * current route is inside it). Storing overrides rather than the full state
   * means a section auto-opens when you navigate into it, and *stays* how you
   * last put it once you have expressed a preference. Derived from `pathname`
   * during render, which is identical on the server and at hydration — no
   * effect, no first-paint flip.
   */
  const [openOverrides, setOpenOverrides] = useState<Record<string, boolean>>({})
  const wide = useIsWide()

  /**
   * True only when the sidebar is actually a 4rem desktop rail — the JS mirror
   * of the `lg:` collapse rules. Anything that cannot be a CSS variant (arming
   * the tooltips, ThemeToggle's shape, which of the two logo slots exists) keys
   * off this rather than off `collapsed`, which stays true on mobile.
   *
   * It is false on the server and on the first client render, but so is
   * `collapsed` — AppShell restores that in an effect too — so the sidebar's
   * first paint is the expanded one in every environment and nothing shifts
   * between the server HTML and hydration.
   */
  const rail = collapsed && wide
  const ctx: RowContext = { collapsed, tips: rail, onNavigate: onClose }

  const foldLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar'

  /** `fallback` is the section's default; a stored override always wins. */
  const isOpen = (id: string, fallback: boolean) => openOverrides[id] ?? fallback
  const toggleSection = (id: string, current: boolean) =>
    setOpenOverrides((prev) => ({ ...prev, [id]: !current }))

  return (
    <>
      {/* Scrim only exists on mobile, where the sidebar overlays content. */}
      {open && (
        <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={onClose} aria-hidden />
      )}

      <aside
        className={cn(
          // `dark-rail` (globals.css) pins every --color-* token this subtree
          // reads to its dark values, so the rail stays this shade under the
          // light theme too — see the comment on that rule for why a class
          // does the job here instead of a repainted `bg-canvas`.
          'dark-rail sidebar-bright-text fixed inset-y-0 left-0 z-40 flex w-56 shrink-0 flex-col border-r border-line-soft bg-canvas shadow-2xl transition-[width,transform] duration-200',
          'lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 lg:shadow-none',
          open ? 'translate-x-0' : 'invisible -translate-x-full lg:visible',
          collapsed && 'lg:w-16',
        )}
      >
        {/* ---------------------------------------------------------------- */}
        {/*  Header                                                          */}
        {/* ---------------------------------------------------------------- */}
        <div
          className={cn('flex h-header items-center gap-2 px-3', collapsed && 'lg:justify-center lg:px-2')}
        >
          {/*
           * The fold button lives at the TOP of the sidebar and is the first
           * thing in the header row in BOTH states, so it holds its position as
           * the rail width animates (12px from the left expanded, 14px on the
           * 4rem rail — no perceptible jump). Desktop only: below lg the drawer
           * is dismissed with the X beside it.
           */}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={foldLabel}
            aria-expanded={!collapsed}
            className={cn(
              'hidden size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors lg:grid',
              'hover:bg-elevated hover:text-ink',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
            )}
          >
            <Menu className="size-5" aria-hidden />
          </button>

          {/*
           * Expanded (and at every mobile width): mark + wordmark together.
           * Exactly ONE BrandMark may exist in the document: its gradient and
           * clip-path ids are a pure hash of the component, so a second copy
           * would duplicate them and — because the loser resolves `url(#…)`
           * against the winner's defs, which sit in a `display:none` subtree —
           * render as an unfilled outline. Hence the `rail` branch here rather
           * than two marks toggled with `lg:` visibility classes.
           */}
          {!rail && (
          <Link
            href="/"
            onClick={onClose}
            className={cn(
              'flex min-w-0 items-center gap-2 rounded-lg',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
              collapsed && 'lg:hidden',
            )}
          >
            <BrandMark className="size-8" />
            <span className="truncate text-lg font-black tracking-tight">
              LUCK<span className="text-brand">Y</span>
            </span>
          </Link>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="ml-auto rounded-md p-1.5 text-faint hover:bg-elevated hover:text-ink lg:hidden"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        {/*
         * The rail keeps the logo MARK — only the wordmark goes. There is no
         * room for it beside a 36px fold button in 64px, so it takes the row
         * underneath rather than displacing the button.
         */}
        {rail && (
          <div className="hidden justify-center pb-2 lg:flex">
            <Tooltip label="Lucky — home" disabled={!rail}>
              <Link
                href="/"
                onClick={onClose}
                className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <BrandMark className="size-8" />
                <span className="sr-only">Lucky home</span>
              </Link>
            </Tooltip>
          </div>
        )}

        {/*
          ONE SCROLLER for the nav and the footer together. The footer used to
          sit outside it, next to a `flex-1` nav, which pinned it to the bottom
          of a full-height aside — language, currency and the theme toggle stayed
          on screen however far the games list scrolled. Inside the scroller they
          scroll with it, and they are still the last thing in the column.

          The brand row deliberately stays OUT of this: it is the sidebar's half
          of the header band, and it has to hold that line as the list moves.
        */}
        <div className="no-scrollbar flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
          {/* ---------------------------------------------------------------- */}
          {/*  Grouped nav cards                                               */}
          {/* ---------------------------------------------------------------- */}
          <nav
            aria-label="Main"
            className={cn('space-y-2 px-3 pb-4', collapsed && 'lg:px-2')}
          >
            {GROUPS.map((group) => {
              if (group.kind === 'links') {
                return (
                  <ul key={group.id} className={CARD}>
                    {group.items.map((item) => {
                      if (!item.games) {
                        return (
                          <li key={item.href}>
                            <NavRow item={item} active={pathname === item.href} ctx={ctx} />
                          </li>
                        )
                      }

                      /*
                       * The row that owns the Originals: the games are nested
                       * under Casino rather than given a card of their own, so
                       * the casino's contents sit where the casino does.
                       */
                      const games = GAMES.map((game) => (
                        <li key={game.slug}>
                          <GameRow
                            game={game}
                            active={pathname === `/game/${game.slug}`}
                            ctx={ctx}
                          />
                        </li>
                      ))

                      /*
                       * The rail has no disclosure, so the row falls back to the
                       * plain link it is in the model and the games stay beneath
                       * it as top-level icons — each one's glyph identifies it.
                       */
                      if (rail) {
                        return (
                          <li key={item.href} className="space-y-0.5">
                            <NavRow item={item} active={pathname === item.href} ctx={ctx} />
                            <ul className="space-y-0.5">{games}</ul>
                          </li>
                        )
                      }

                      const open = isOpen(CASINO_SECTION, true)

                      return (
                        <li key={item.href} className="space-y-0.5">
                          <Disclosure
                            head={{ id: CASINO_SECTION, label: item.label, icon: item.icon }}
                            open={open}
                            onToggle={() => toggleSection(CASINO_SECTION, open)}
                            collapsed={collapsed}
                          >
                            {/*
                             * The head toggles rather than navigates, so the
                             * lobby at `item.href` keeps a row of its own — the
                             * same shape as Sports' "All Events".
                             */}
                            <li>
                              <SubRow
                                child={{ href: item.href, label: 'All Games' }}
                                active={pathname === item.href}
                                onNavigate={onClose}
                              />
                            </li>
                            {games}
                          </Disclosure>
                        </li>
                      )
                    })}
                  </ul>
                )
              }

              return (
                <div key={group.id} className={CARD}>
                  {group.sections.map((section) => {
                    const holdsActive = section.children.some((c) => within(pathname, c.href))

                    /*
                     * On the rail the section folds to a single icon pointing at
                     * its primary child, carrying the section's own label into
                     * the tooltip. Branching in JS on `rail` (not a `lg:` class)
                     * because the two shapes are different elements, not one
                     * element restyled — the same reason the BrandMark does it.
                     * `rail` and `collapsed` are both false on the first render
                     * in every environment, so hydration still matches.
                     */
                    if (rail) {
                      return (
                        <NavRow
                          key={section.id}
                          item={{
                            href: section.children[0].href,
                            label: section.label,
                            icon: section.icon,
                            badge: section.badge,
                          }}
                          active={holdsActive}
                          ctx={ctx}
                        />
                      )
                    }

                    const open = isOpen(section.id, holdsActive)

                    return (
                      <Disclosure
                        key={section.id}
                        head={section}
                        open={open}
                        onToggle={() => toggleSection(section.id, open)}
                        collapsed={collapsed}
                      >
                        {section.children.map((child) => (
                          <li key={child.href}>
                            <SubRow
                              child={child}
                              active={pathname === child.href}
                              onNavigate={onClose}
                            />
                          </li>
                        ))}
                      </Disclosure>
                    )
                  })}
                </div>
              )
            })}
          </nav>

          {/* ---------------------------------------------------------------- */}
          {/*  Footer: language · currency · theme                             */}
          {/* ---------------------------------------------------------------- */}
          <div
            className={cn(
              'mt-auto space-y-1 border-t border-line-soft p-3',
              collapsed && 'lg:px-2',
            )}
          >
            {/*
             * Display-only for now: there is no i18n layer, so this is a real
             * <button> that deliberately does nothing rather than a link to a
             * route that does not exist. `aria-disabled` (not `disabled`) keeps
             * it reachable by keyboard so its state is discoverable, and the
             * static styling — no hover, default cursor — makes the inertness
             * visible rather than a surprise on click.
             */}
            <Tooltip label="English — language options coming soon" disabled={!rail}>
              <button
                type="button"
                aria-disabled="true"
                className={cn(
                  'flex w-full cursor-default items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium text-muted',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                  collapsed && 'lg:justify-center lg:px-0',
                )}
              >
                <FlagIcon code="en" className={cn('size-5 shrink-0', collapsed && 'lg:size-6')} />
                <span className={labelClasses(collapsed)}>English</span>
                <ChevronRight
                  className={cn('size-4 shrink-0 text-faint', collapsed && 'lg:hidden')}
                  aria-hidden
                />
                <span className="sr-only">(language options coming soon)</span>
              </button>
            </Tooltip>

            {/* The picker itself lives in the TopBar and on /wallet; this reflects it. */}
            <Tooltip label={`${currency} — open wallet`} disabled={!rail}>
              <Link
                href="/wallet"
                onClick={onClose}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium text-muted transition-colors',
                  'hover:bg-elevated/60 hover:text-ink',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                  collapsed && 'lg:justify-center lg:px-0',
                )}
              >
                <CoinIcon
                  code={currency}
                  className={cn('size-5 shrink-0', collapsed && 'lg:size-6')}
                />
                <span className={labelClasses(collapsed)}>{currency}</span>
                <ChevronRight
                  className={cn('size-4 shrink-0 text-faint', collapsed && 'lg:hidden')}
                  aria-hidden
                />
              </Link>
            </Tooltip>

            {/*
             * Segmented control when expanded, single square button on the rail.
             * It takes `rail`, not `collapsed`: ThemeToggle picks its form in JS
             * rather than with an `lg:` variant, so raw `collapsed` would drop a
             * 32px square into the full-width mobile drawer.
             */}
            <div className={cn('pt-1', collapsed && 'lg:flex lg:justify-center')}>
              <ThemeToggle collapsed={rail} />
            </div>

            <p className={cn('px-1 pt-1 text-[10px] leading-relaxed text-faint', collapsed && 'lg:hidden')}>
              Play-money demo. 18+. Gamble responsibly.
            </p>
          </div>
        </div>

      </aside>
    </>
  )
}
