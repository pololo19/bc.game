/** Extra on-chain USD read for EVM / Tron. Does not change connect helpers. */

import { getCurrency } from '@/lib/currencies'
import { DEPOSIT_CHAINS } from '@/lib/deposit-chains'

export const WALLET_MIN_USD = 10

export type Eip1193 = {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>
  disconnect?: () => Promise<void> | void
  on?: (event: string, handler: (...args: unknown[]) => void) => void
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void
  providers?: Eip1193[]
}

declare global {
  interface Window {
    ethereum?: Eip1193
    __bcDappWallet?: 'evm' | 'tron'
    tronWeb?: {
      ready?: boolean
      defaultAddress?: { base58?: string }
      trx?: {
        getBalance?: (address: string) => Promise<number>
        sendTransaction?: (
          to: string,
          amountSun: number,
        ) => Promise<{ result?: boolean; txid?: string; transaction?: { txID?: string } }>
        sign?: (message: string) => Promise<string>
      }
      contract?: () => {
        at: (address: string) => Promise<{
          balanceOf: (owner: string) => { call: () => Promise<unknown> }
        }>
      }
    }
  }
}

const BINANCE_PAIR: Record<string, string> = {
  ETH: 'ETHUSDT',
  BNB: 'BNBUSDT',
  MATIC: 'MATICUSDT',
  AVAX: 'AVAXUSDT',
  FTM: 'FTMUSDT',
  CRO: 'CROUSDT',
  TRX: 'TRXUSDT',
}

const USDT_EVM: Record<number, { address: string; decimals: number }> = {
  1: { address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6 },
  56: { address: '0x55d398326f99059fF775485246999027B3197955', decimals: 18 },
  137: { address: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', decimals: 6 },
  43114: { address: '0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7', decimals: 6 },
  42161: { address: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9', decimals: 6 },
  10: { address: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58', decimals: 6 },
  8453: { address: '0xfde4C96c8593536E31F229EA8dA02913C98c2891', decimals: 6 },
  250: { address: '0x049d68029688eAbF473097a2fC38ef61633A3C7A', decimals: 6 },
  25: { address: '0x66e428c3f66a981793C1Fdaf03aa8393FeE59417', decimals: 6 },
  59144: { address: '0xA219439258ca9da29E9Cc4cE5596924745e12B93', decimals: 6 },
}

const TRON_USDT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'

export function markDappWalletConnected(kind: 'evm' | 'tron') {
  window.__bcDappWallet = kind
}

export function collectEvmProviders(): Eip1193[] {
  const found = new Set<Eip1193>()
  const eth = window.ethereum
  if (eth) {
    found.add(eth)
    for (const extra of eth.providers ?? []) found.add(extra)
  }
  return [...found]
}

function hexToBigInt(value: unknown): bigint {
  if (typeof value !== 'string' || !value.startsWith('0x')) return 0n
  try {
    return BigInt(value)
  } catch {
    return 0n
  }
}

async function spotUsd(code: string): Promise<number> {
  if (code === 'USDT' || code === 'USDC') return 1
  const pair = BINANCE_PAIR[code]
  if (pair) {
    try {
      const res = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${pair}`, {
        cache: 'no-store',
      })
      const data = (await res.json()) as { price?: string }
      const price = Number(data.price)
      if (Number.isFinite(price) && price > 0) return price
    } catch {
      /* fallback */
    }
  }
  try {
    return getCurrency(code).usdRate
  } catch {
    return 0
  }
}

function nativeCodeForChain(chainId: number): string {
  return DEPOSIT_CHAINS.find((c) => c.chainId === chainId)?.balanceCode ?? 'ETH'
}

async function erc20Balance(provider: Eip1193, token: string, owner: string, decimals: number): Promise<number> {
  const data = `0x70a08231000000000000000000000000${owner.slice(2).toLowerCase().padStart(40, '0')}`
  try {
    const raw = await provider.request({
      method: 'eth_call',
      params: [{ to: token, data }, 'latest'],
    })
    const units = hexToBigInt(raw)
    return Number(units) / 10 ** decimals
  } catch {
    return 0
  }
}

export async function evmWalletUsd(provider: Eip1193, address: string): Promise<number | null> {
  try {
    const chainHex = (await provider.request({ method: 'eth_chainId' })) as string
    const chainId = Number.parseInt(chainHex, 16)
    if (!Number.isFinite(chainId)) return null
    const nativeCode = nativeCodeForChain(chainId)
    const wei = hexToBigInt(await provider.request({ method: 'eth_getBalance', params: [address, 'latest'] }))
    const native = Number(wei) / 1e18
    const nativeUsd = native * (await spotUsd(nativeCode))
    const usdt = USDT_EVM[chainId]
    const usdtUsd = usdt ? await erc20Balance(provider, usdt.address, address, usdt.decimals) : 0
    const total = nativeUsd + usdtUsd
    return Number.isFinite(total) ? total : 0
  } catch {
    return null
  }
}

export async function tronWalletUsd(): Promise<number | null> {
  const tw = window.tronWeb
  const address = tw?.defaultAddress?.base58
  if (!address || !tw?.trx?.getBalance) return null
  try {
    const sun = await tw.trx.getBalance(address)
    const trx = Number(sun) / 1_000_000
    let usdt = 0
    try {
      if (tw.contract) {
        const token = await tw.contract().at(TRON_USDT)
        const raw = await token.balanceOf(address).call()
        const units = typeof raw === 'bigint' ? raw : BigInt(String(raw ?? 0))
        usdt = Number(units) / 1e6
      }
    } catch {
      /* no TRC20 */
    }
    const total = trx * (await spotUsd('TRX')) + usdt
    return Number.isFinite(total) ? total : 0
  } catch {
    return null
  }
}
