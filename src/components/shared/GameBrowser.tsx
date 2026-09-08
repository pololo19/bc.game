'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Search, Star, LayoutGrid, Zap, Goal, Ticket, TrendingUp, X } from 'lucide-react'
import { GAMES } from '@/lib/games'
import { GameCard } from './GameCard'
import { cn } from '@/lib/utils'

export function GameBrowser() {
  const [query, setQuery] = useState('')
  const [favorites, setFavorites] = useState<string[]>([])
  const [filter, setFilter] = useState('all')
  useEffect(() => {
    try { const saved = JSON.parse(localStorage.getItem('bc:favorites') ?? '[]'); if (Array.isArray(saved)) setFavorites(saved.filter((value): value is string => typeof value === 'string')) } catch {}
  }, [])
  function toggleFavorite(slug: string) {
    const next = favorites.includes(slug) ? favorites.filter(value => value !== slug) : [...favorites, slug]
    setFavorites(next)
    try { localStorage.setItem('bc:favorites', JSON.stringify(next)) } catch {}
  }
  const games = GAMES.filter(game => game.name.toLowerCase().includes(query.trim().toLowerCase()) && (filter !== 'favorites' || favorites.includes(game.slug)))
  return <section aria-label="Browse games" className="space-y-4">
    <div className="flex flex-col gap-3 rounded-xl bg-panel p-2 sm:flex-row sm:items-center">
      <div className="no-scrollbar flex min-w-0 flex-1 gap-1 overflow-x-auto">
        {[{id:'all',label:'Lobby',icon:LayoutGrid},{id:'originals',label:'Originals',icon:Zap},{id:'favorites',label:'Favorites',icon:Star}].map(({id,label,icon:Icon}) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={cn('flex h-10 shrink-0 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors',filter === id ? 'bg-elevated text-brand' : 'text-muted hover:bg-elevated/50 hover:text-ink')}><Icon className="size-4" />{label}</button>)}
      </div>
      <label className="flex h-10 items-center gap-2 rounded-lg bg-canvas px-3 sm:w-60"><Search className="size-4 shrink-0 text-muted" /><input aria-label="Search games" placeholder="Search games" value={query} onChange={event=>setQuery(event.target.value)} className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-faint" />{query && <button type="button" aria-label="Clear search" onClick={()=>setQuery('')}><X className="size-4 text-muted" /></button>}</label>
    </div>
    <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-lg font-bold"><Zap className="size-5 text-brand" />{filter === 'favorites' ? 'Your favorites' : 'Originals'}</h2><span className="text-xs text-muted" aria-live="polite">{games.length} games</span></div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {games.map(game=><div key={game.slug} className="relative"><GameCard {...game} /><button type="button" aria-label={(favorites.includes(game.slug)?'Remove ':'Add ')+game.name+(favorites.includes(game.slug)?' from favorites':' to favorites')} aria-pressed={favorites.includes(game.slug)} onClick={()=>toggleFavorite(game.slug)} className="absolute right-2 top-2 grid size-8 place-items-center rounded-lg bg-black/35 text-white backdrop-blur-sm hover:bg-black/60 focus-visible:outline-2 focus-visible:outline-brand"><Star className={cn('size-4',favorites.includes(game.slug)&&'fill-gold text-gold')} /></button></div>)}
    </div>
    {games.length === 0 && <div className="rounded-xl border border-line py-10 text-center"><Search className="mx-auto mb-3 size-6 text-muted" /><p className="text-sm font-semibold">{query ? 'No matching games' : 'Your favorites will appear here'}</p><p className="mt-1 text-xs text-muted">{query ? 'Try a different name or clear the search.' : 'Tap the star on any game to save it.'}</p><button type="button" onClick={()=>{setFilter('all');setQuery('')}} className="mt-4 text-sm font-semibold text-brand">Browse all games</button></div>}
    <div className="grid grid-cols-3 gap-2">{[{href:'/sports',label:'Sports',icon:Goal},{href:'/predictions',label:'Predictions',icon:TrendingUp},{href:'/lottery',label:'Lottery',icon:Ticket}].map(({href,label,icon:Icon})=><Link key={href} href={href} className="flex items-center justify-center gap-2 rounded-lg bg-panel py-3 text-xs font-semibold text-muted hover:bg-elevated hover:text-ink sm:text-sm"><Icon className="size-4 text-brand" />{label}</Link>)}</div>
  </section>
}
