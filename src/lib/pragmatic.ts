export interface PragmaticGame {
  slug: string
  symbol: string
  name: string
  rtp: string
  maxWin: string
  volatility: 'High' | 'Very High' | 'Medium'
  accent: string
  from: string
  via: string
  to: string
  badge?: string
}

export const PRAGMATIC_GAMES: PragmaticGame[] = [
  {
    slug: 'gates-of-olympus',
    symbol: 'vs20olympgate',
    name: 'Gates of Olympus',
    rtp: '96.50%',
    maxWin: '5,000×',
    volatility: 'Very High',
    accent: '#FBBF24',
    from: '#4c1d95',
    via: '#1e1b4b',
    to: '#061121',
    badge: 'HOT',
  },
  {
    slug: 'sweet-bonanza',
    symbol: 'vs20fruitsw',
    name: 'Sweet Bonanza',
    rtp: '96.48%',
    maxWin: '21,100×',
    volatility: 'High',
    accent: '#F472B6',
    from: '#9d174d',
    via: '#4c0519',
    to: '#061121',
    badge: 'POPULAR',
  },
  {
    slug: 'sugar-rush',
    symbol: 'vs20sugarrush',
    name: 'Sugar Rush',
    rtp: '96.50%',
    maxWin: '5,000×',
    volatility: 'Very High',
    accent: '#EC4899',
    from: '#86198f',
    via: '#3b0764',
    to: '#061121',
    badge: 'HOT',
  },
  {
    slug: 'big-bass-bonanza',
    symbol: 'vs10bbbonanza',
    name: 'Big Bass Bonanza',
    rtp: '96.71%',
    maxWin: '2,100×',
    volatility: 'High',
    accent: '#0DFDE4',
    from: '#0369a1',
    via: '#0c2442',
    to: '#061121',
  },
  {
    slug: 'the-dog-house',
    symbol: 'vs20doghouse',
    name: 'The Dog House',
    rtp: '96.51%',
    maxWin: '6,750×',
    volatility: 'Very High',
    accent: '#FB923C',
    from: '#9a3412',
    via: '#431407',
    to: '#061121',
  },
  {
    slug: 'starlight-princess',
    symbol: 'vs20starlight',
    name: 'Starlight Princess',
    rtp: '96.50%',
    maxWin: '5,000×',
    volatility: 'Very High',
    accent: '#38BDF8',
    from: '#1d4ed8',
    via: '#1e1b4b',
    to: '#061121',
  },
  {
    slug: 'zeus-vs-hades',
    symbol: 'vs15godsofwar',
    name: 'Zeus vs Hades',
    rtp: '96.07%',
    maxWin: '15,000×',
    volatility: 'Very High',
    accent: '#EF4444',
    from: '#991b1b',
    via: '#1e1b4b',
    to: '#061121',
    badge: 'NEW',
  },
  {
    slug: 'fruit-party',
    symbol: 'vs20fruitparty',
    name: 'Fruit Party',
    rtp: '96.47%',
    maxWin: '5,000×',
    volatility: 'High',
    accent: '#4ADE80',
    from: '#15803d',
    via: '#14532d',
    to: '#061121',
  },
  {
    slug: 'wolf-gold',
    symbol: 'vs25wolfgold',
    name: 'Wolf Gold',
    rtp: '96.01%',
    maxWin: '2,500×',
    volatility: 'Medium',
    accent: '#F59E0B',
    from: '#92400e',
    via: '#3b0764',
    to: '#061121',
  },
  {
    slug: 'buffalo-king-megaways',
    symbol: 'vswaysbufking',
    name: 'Buffalo King Megaways',
    rtp: '96.52%',
    maxWin: '5,000×',
    volatility: 'Very High',
    accent: '#F97316',
    from: '#7c2d12',
    via: '#271207',
    to: '#061121',
  },
]

export function getPragmaticGame(slug: string): PragmaticGame | undefined {
  return PRAGMATIC_GAMES.find((g) => g.slug === slug)
}

export function pragmaticDemoUrl(symbol: string): string {
  const params = new URLSearchParams({
    gameSymbol: symbol,
    websiteUrl: 'https://demogamesfree.pragmaticplay.net',
    jurisdiction: '99',
    lobby_url: 'https://www.pragmaticplay.com/en/',
    lang: 'EN',
    cur: 'USD',
  })
  return `https://demogamesfree.pragmaticplay.net/gs2c/openGame.do?${params.toString()}`
}
