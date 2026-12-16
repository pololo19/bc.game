/**
 * Deposit address book — edit this file to set the wallets shown in
 * On-chain deposit.
 *
 * Lookup order for a selected network + coin:
 *   1. assets["network:COIN"]     e.g. assets['ethereum:USDT']
 *   2. networks.ethereum          per-chain override
 *   3. family default (evm / tron / solana / bitcoin / stellar)
 *
 * Leave a string empty ('') to skip that level and use the next one.
 * Family defaults in this file win over NEXT_PUBLIC_DEPOSIT_* env values.
 */

export type DepositNetworkId =
  | 'ethereum'
  | 'bsc'
  | 'polygon'
  | 'avalanche'
  | 'arbitrum'
  | 'optimism'
  | 'base'
  | 'fantom'
  | 'cronos'
  | 'linea'
  | 'tron'
  | 'solana'
  | 'bitcoin'
  | 'stellar'

export type AddressFamily = 'evm' | 'tron' | 'solana' | 'bitcoin' | 'stellar'

export type DepositAssetKey = `${DepositNetworkId}:${string}`

export const depositConfig = {
  evm: '0xf8FE8248E5e35E57C723b6621fBdad7f06e61FeD',
  tron: 'TKn4u8wZ3NpWduBk2emoJHeysTguY1dfxW',
  solana: '3YRniQFHyu51taWp1VSeHjGAQX7g7jtf6N26SnYoAbCY',
  bitcoin: 'bc1q7vqcgeahpgg5mrw47t78ytf6c037ucf8ndlcxe',
  stellar: 'GCDBYYOO55PL5PLU2OURCON5XJEV3UB5JE65IHPMRGKE4FQGVO4EQUPZ',

  /**
   * Per-network addresses. Fill only the chains that need a different wallet
   * from the family default.
   */
  networks: {
    ethereum: '0xf8FE8248E5e35E57C723b6621fBdad7f06e61FeD',
    bsc: '0xf8FE8248E5e35E57C723b6621fBdad7f06e61FeD',
    polygon: '0xf8FE8248E5e35E57C723b6621fBdad7f06e61FeD',
    avalanche: '0xf8FE8248E5e35E57C723b6621fBdad7f06e61FeD',
    arbitrum: '0xf8FE8248E5e35E57C723b6621fBdad7f06e61FeD',
    optimism: '0xf8FE8248E5e35E57C723b6621fBdad7f06e61FeD',
    base: '0xf8FE8248E5e35E57C723b6621fBdad7f06e61FeD',
    fantom: '0xf8FE8248E5e35E57C723b6621fBdad7f06e61FeD',
    cronos: '0xf8FE8248E5e35E57C723b6621fBdad7f06e61FeD',
    linea: '0xf8FE8248E5e35E57C723b6621fBdad7f06e61FeD',
    tron: 'TKn4u8wZ3NpWduBk2emoJHeysTguY1dfxW',
    solana: '3YRniQFHyu51taWp1VSeHjGAQX7g7jtf6N26SnYoAbCY',
    bitcoin: 'bc1q7vqcgeahpgg5mrw47t78ytf6c037ucf8ndlcxe',
    stellar: 'GCDBYYOO55PL5PLU2OURCON5XJEV3UB5JE65IHPMRGKE4FQGVO4EQUPZ',
  } satisfies Record<DepositNetworkId, string>,

  /**
   * Optional per-network + coin wallets.
   * Example: 'bsc:USDT': '0xUsdtOnlyOnBsc'
   */
  assets: {
    // 'ethereum:USDT': '',
  } as Partial<Record<DepositAssetKey, string>>,
}

const PLACEHOLDER = /YourEvmTreasury|YourTronTreasury/i

function envFamilyAddress(family: AddressFamily): string {
  if (typeof process === 'undefined') return ''
  const raw =
    family === 'evm'
      ? process.env.NEXT_PUBLIC_DEPOSIT_EVM_ADDRESS
      : family === 'tron'
        ? process.env.NEXT_PUBLIC_DEPOSIT_TRON_ADDRESS
        : family === 'solana'
          ? process.env.NEXT_PUBLIC_DEPOSIT_SOLANA_ADDRESS
          : family === 'bitcoin'
            ? process.env.NEXT_PUBLIC_DEPOSIT_BTC_ADDRESS
            : family === 'stellar'
              ? process.env.NEXT_PUBLIC_DEPOSIT_STELLAR_ADDRESS
              : ''
  const value = raw?.trim() ?? ''
  if (!value || PLACEHOLDER.test(value)) return ''
  return value
}

function firstNonEmpty(...values: (string | undefined)[]): string {
  for (const value of values) {
    const trimmed = value?.trim()
    if (trimmed) return trimmed
  }
  return ''
}

export function familyOfNetwork(network: DepositNetworkId): AddressFamily {
  if (network === 'tron') return 'tron'
  if (network === 'solana') return 'solana'
  if (network === 'bitcoin') return 'bitcoin'
  if (network === 'stellar') return 'stellar'
  return 'evm'
}

function familyDefault(family: AddressFamily): string {
  return depositConfig[family]
}

/** Resolve the house address for a network (and optional coin). */
export function resolveDepositAddress(network: DepositNetworkId, asset?: string): string {
  const family = familyOfNetwork(network)
  const assetKey = asset ? (`${network}:${asset.toUpperCase()}` as DepositAssetKey) : undefined

  return firstNonEmpty(
    assetKey ? depositConfig.assets[assetKey] : '',
    depositConfig.networks[network],
    familyDefault(family),
    envFamilyAddress(family),
  )
}
