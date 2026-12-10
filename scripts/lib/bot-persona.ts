/** Shared fake-player names, chat lines, and stake helpers for bot sims. */

const ADJECTIVES = [
  'Lucky', 'Silent', 'Crypto', 'Neon', 'Golden', 'Shadow', 'Rapid', 'Cosmic',
  'Frost', 'Blazing', 'Iron', 'Pixel', 'Quantum', 'Turbo', 'Mystic', 'Wild',
  'Atomic', 'Velvet', 'Hyper', 'Solar', 'Lunar', 'Storm', 'Prime', 'Nova',
  'Alpha', 'Beta', 'Cyber', 'Diesel', 'Electric', 'Frozen', 'Ghost', 'Hazard',
  'Ivory', 'Jade', 'Karma', 'Laser', 'Maple', 'Nitro', 'Orbit', 'Phantom',
  'Rogue', 'Sonic', 'Thunder', 'Ultra', 'Viper', 'Wolf', 'Xeno', 'Zenith',
]

const NOUNS = [
  'Whale', 'Fox', 'Wolf', 'Tiger', 'Shark', 'Panda', 'Eagle', 'Dragon',
  'Knight', 'Pilot', 'Miner', 'Dealer', 'Runner', 'Trader', 'Hunter', 'Ace',
  'King', 'Queen', 'Jester', 'Cowboy', 'Samurai', 'Ninja', 'Wizard', 'Rebel',
  'Rocket', 'Comet', 'Orbit', 'Pulse', 'Spark', 'Blade', 'Hammer', 'Anchor',
  'Beacon', 'Cipher', 'Drift', 'Echo', 'Flare', 'Glitch', 'Haven', 'Ion',
]

const CHAT_LINES = [
  'gm',
  'gl everyone',
  'lets gooo',
  'nice hit',
  'almost had it',
  'one more spin',
  'this round is cooked',
  'big win incoming',
  'cashed out at 2x safe',
  'going for moon',
  'who else is on crash?',
  'limbo printing today',
  'dice is cold rn',
  'plinko god mode',
  'just topped up',
  'bankroll recovery arc',
  'dont chase lol',
  'verified seed, all good',
  'that multiplier was crazy',
  'send it',
  'brb',
  'back',
  'watching the chart',
  ' trenball green?',
  'red is sus',
  'small bets only',
  'yolo 25',
  'free money?',
  'house always wins… until it doesnt',
  'nice cashout',
  'rip that 1.01',
  'next round is mine',
  'feeling lucky',
  'volume up',
  'chat is live',
  'who hit 100x?',
  'keep stacking',
  'slow and steady',
  'max win soon',
  'this game hits different',
]

const AVATARS = [
  '/img/avatar-1.png',
  '/img/avatar-2.png',
  '/img/avatar-3.png',
  '/img/avatar-4.png',
  '/img/avatar-5.png',
]

export const BOT_EMAIL_DOMAIN = 'bot.local'
export const BOT_PASSWORD = 'botpass123'
export const BOT_COUNT_DEFAULT = 4200

export function botEmail(index: number): string {
  return `sim${String(index).padStart(5, '0')}@${BOT_EMAIL_DOMAIN}`
}

export function botUsername(index: number): string {
  const a = ADJECTIVES[index % ADJECTIVES.length]
  const n = NOUNS[Math.floor(index / ADJECTIVES.length) % NOUNS.length]
  const suffix = String(index).padStart(4, '0')
  return `${a}${n}${suffix}`
}

export function botAvatar(index: number): string {
  return AVATARS[index % AVATARS.length]
}

export function randomChatLine(): string {
  return CHAT_LINES[Math.floor(Math.random() * CHAT_LINES.length)]
}

export function randomStake(): string {
  const roll = Math.random()
  let amount: number
  if (roll < 0.4) {
    amount = 0.2 + Math.random() * 4.8 // $0.20 – $5.00
  } else if (roll < 0.75) {
    amount = 5 + Math.random() * 25 // $5.00 – $30.00
  } else if (roll < 0.93) {
    amount = 30 + Math.random() * 90 // $30.00 – $120.00
  } else {
    amount = 120 + Math.random() * 280 // $120.00 – $400.00
  }
  return (Math.round(amount * 20) / 20).toFixed(2)
}

export function randomBankrollUsdt(): number {
  // Skewed: many mid-roll, few whales.
  const roll = Math.random()
  if (roll < 0.55) return 200 + Math.floor(Math.random() * 1_800)
  if (roll < 0.85) return 2_000 + Math.floor(Math.random() * 8_000)
  if (roll < 0.97) return 10_000 + Math.floor(Math.random() * 40_000)
  return 50_000 + Math.floor(Math.random() * 250_000)
}

/** Lifetime wagered in USD minor units (1e-8) for VIP tier look. */
export function randomWageredMinor(): bigint {
  const usd = (() => {
    const roll = Math.random()
    if (roll < 0.45) return Math.floor(Math.random() * 900)
    if (roll < 0.7) return 1_000 + Math.floor(Math.random() * 8_000)
    if (roll < 0.88) return 10_000 + Math.floor(Math.random() * 35_000)
    if (roll < 0.97) return 50_000 + Math.floor(Math.random() * 180_000)
    return 250_000 + Math.floor(Math.random() * 900_000)
  })()
  return BigInt(usd) * 100_000_000n
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function jitter(minMs: number, maxMs: number): number {
  return minMs + Math.floor(Math.random() * (maxMs - minMs + 1))
}
