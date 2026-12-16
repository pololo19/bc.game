/**
 * Browser-safe barrel: pure game maths and the game registry only. Anything that
 * needs Node crypto (the RNG itself, the crash chain) is imported directly from
 * its own module by server code.
 */
export * from './dice'
export * from './limbo'
export * from './mines'
export * from './plinko'
export * from './wheel'
export * from './crash'
export * from './coinflip'
export * from './shuffle'

export const GAMES = [
  { slug: 'dice', name: 'Dice', tagline: 'Roll over or under', edge: '1%', accent: '#f6c945' },
  { slug: 'limbo', name: 'Limbo', tagline: 'How high can you go', edge: '1%', accent: '#5b8cff' },
  { slug: 'mines', name: 'Mines', tagline: 'Find the gems', edge: '1%', accent: '#43d9a3' },
  { slug: 'plinko', name: 'Plinko', tagline: 'Drop and pray', edge: '1%', accent: '#ff6b9d' },
  { slug: 'wheel', name: 'Wheel', tagline: 'Spin to win', edge: '1%', accent: '#a479ff' },
  { slug: 'crash', name: 'Crash', tagline: 'Cash out before the bust', edge: '1%', accent: '#ff5c5c' },
  { slug: 'coinflip', name: 'Coinflip', tagline: 'Flip & build a streak', edge: '1%', accent: '#FBBF24' },
] as const

export type GameSlug = (typeof GAMES)[number]['slug']

export const GAME_SLUGS = GAMES.map((g) => g.slug) as GameSlug[]

export function isGameSlug(value: string): value is GameSlug {
  return (GAME_SLUGS as string[]).includes(value)
}
