/**
 * All balances are BigInt in minor units with 8 decimal places, regardless of the
 * currency's real-world precision. Display precision is a presentation concern only.
 */
export const DECIMALS = 8
export const UNIT = 10n ** BigInt(DECIMALS)

export interface Currency {
  code: string
  name: string
  symbol: string
  displayDecimals: number
  /** Indicative USD price, used for VIP wager tracking and leaderboards. */
  usdRate: number
  color: string
  faucet: number // demo top-up amount, in whole units
}

/**
 * Playable balances for Accepted Networks (EVM + Tron).
 * ETH covers Ethereum / Arbitrum / Optimism / Base / Linea.
 */
export const CURRENCIES: Currency[] = [
  { code: 'ETH', name: 'Ethereum', symbol: 'Ξ', displayDecimals: 6, usdRate: 3400, color: '#627eea', faucet: 0.01 },
  { code: 'BNB', name: 'BNB', symbol: 'B', displayDecimals: 4, usdRate: 580, color: '#f3ba2f', faucet: 0.05 },
  { code: 'MATIC', name: 'Polygon', symbol: '◆', displayDecimals: 4, usdRate: 0.45, color: '#8247e5', faucet: 20 },
  { code: 'AVAX', name: 'Avalanche', symbol: 'A', displayDecimals: 4, usdRate: 35, color: '#e84142', faucet: 0.5 },
  { code: 'FTM', name: 'Fantom', symbol: 'F', displayDecimals: 4, usdRate: 0.7, color: '#1969ff', faucet: 50 },
  { code: 'CRO', name: 'Cronos', symbol: 'C', displayDecimals: 4, usdRate: 0.12, color: '#002d74', faucet: 100 },
  { code: 'TRX', name: 'Tron', symbol: 'T', displayDecimals: 4, usdRate: 0.12, color: '#ff0013', faucet: 200 },
  { code: 'SOL', name: 'Solana', symbol: 'S', displayDecimals: 4, usdRate: 180, color: '#9945ff', faucet: 0.2 },
  { code: 'BTC', name: 'Bitcoin', symbol: '₿', displayDecimals: 8, usdRate: 95000, color: '#f7931a', faucet: 0.001 },
  { code: 'XLM', name: 'Stellar', symbol: '*', displayDecimals: 4, usdRate: 0.4, color: '#14b6e7', faucet: 100 },
  { code: 'USDT', name: 'Tether', symbol: '₮', displayDecimals: 2, usdRate: 1, color: '#26a17b', faucet: 50 },
  { code: 'USDC', name: 'USD Coin', symbol: '$', displayDecimals: 2, usdRate: 1, color: '#2775ca', faucet: 50 },
]

export const CURRENCY_CODES = CURRENCIES.map((c) => c.code)
export const DEFAULT_CURRENCY = 'USDT'

/** One playable coin, chosen uniformly. Used by demo bots. */
export function randomCurrencyCode(): string {
  return CURRENCY_CODES[Math.floor(Math.random() * CURRENCY_CODES.length)]!
}

/**
 * Express a dollar stake in `code` so a bot's chip matches that coin's price.
 * A $40 bet is 40 USDT, about 0.01 ETH, or a few hundred TRX.
 */
export function stakeFromUsd(usd: number, code: string): string {
  const currency = getCurrency(code)
  const native = usd / currency.usdRate
  const text = native.toFixed(currency.displayDecimals)
  return Number(text) > 0 ? text : native.toFixed(DECIMALS)
}

/** UI wagers are USD strings — convert to the selected coin before hitting the API. */
export function usdToStake(usd: string | number, code: string): string {
  const value = typeof usd === 'number' ? usd : Number(usd)
  if (!Number.isFinite(value) || value <= 0) return stakeFromUsd(0, code)
  return stakeFromUsd(value, code)
}

/** Reverse of `toUsdMinor`: USD minor units → native minor units at the coin's rate. */
export function usdMinorToNativeMinor(usdMinor: bigint, code: string): bigint {
  const scaled = BigInt(Math.round(getCurrency(code).usdRate * 1e6))
  if (scaled <= 0n) return 0n
  return (usdMinor * 1_000_000n) / scaled
}

/** Format a USD decimal amount for bet inputs (always 2dp presentation). */
export function formatUsdAmount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0.00'
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

const BY_CODE = new Map(CURRENCIES.map((c) => [c.code, c]))

export function getCurrency(code: string): Currency {
  const currency = BY_CODE.get(code)
  if (!currency) throw new Error(`Unknown currency: ${code}`)
  return currency
}

export function isCurrency(code: string): boolean {
  return BY_CODE.has(code)
}

/** Parse a user-entered decimal string into minor units, without float rounding. */
export function toMinor(input: string | number): bigint {
  const text = typeof input === 'number' ? input.toFixed(DECIMALS) : input.trim()
  if (!/^-?\d*\.?\d*$/.test(text) || text === '' || text === '.') {
    throw new Error('Invalid amount')
  }
  const negative = text.startsWith('-')
  const [whole = '0', fraction = ''] = text.replace('-', '').split('.')
  const padded = (fraction + '0'.repeat(DECIMALS)).slice(0, DECIMALS)
  const value = BigInt(whole || '0') * UNIT + BigInt(padded || '0')
  return negative ? -value : value
}

/** Minor units → display string, trimmed to the currency's precision. */
export function fromMinor(amount: bigint, code?: string): string {
  const decimals = code ? getCurrency(code).displayDecimals : DECIMALS
  const negative = amount < 0n
  const abs = negative ? -amount : amount
  const whole = abs / UNIT
  const fraction = (abs % UNIT).toString().padStart(DECIMALS, '0').slice(0, decimals)
  const body = decimals > 0 ? `${whole}.${fraction}` : `${whole}`
  return negative ? `-${body}` : body
}

export function toNumber(amount: bigint): number {
  return Number(amount) / Number(UNIT)
}

/** Normalise any currency amount to USD minor units, for VIP + leaderboards. */
export function toUsdMinor(amount: bigint, code: string): bigint {
  const rate = getCurrency(code).usdRate
  // Scale by 1e6 first to keep sub-cent precision on cheap coins.
  return (amount * BigInt(Math.round(rate * 1e6))) / 1_000_000n
}

export function formatUsd(amount: bigint): string {
  const value = toNumber(amount)
  return value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
}
