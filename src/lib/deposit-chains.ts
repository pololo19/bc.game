/** Client + server shared deposit chain config — all Accepted Networks. */

export type WalletFamily = 'evm' | 'tron'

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

export interface DepositAsset {
  code: string
  label: string
  /** Native chain transfer vs wallet-signed credit. */
  mode: 'native' | 'signed'
}

export interface DepositChainOption {
  id: DepositNetworkId
  family: WalletFamily
  label: string
  description: string
  icon: string
  /** Primary balance ticker shown for this network. */
  balanceCode: string
  /** EIP-155 chain id for MetaMask switch (EVM only). */
  chainId?: number
  /** wallet_addEthereumChain params when the chain is missing. */
  addChain?: {
    chainName: string
    nativeCurrency: { name: string; symbol: string; decimals: number }
    rpcUrls: string[]
    blockExplorerUrls: string[]
  }
  assets: DepositAsset[]
  /** Public house address — override with NEXT_PUBLIC_DEPOSIT_* env. */
  defaultAddress: string
}

const EVM_HOUSE = '0x1111111111111111111111111111111111111111'
const TRON_HOUSE = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb'

function withStables(native: DepositAsset): DepositAsset[] {
  return [
    native,
    { code: 'USDT', label: 'USDT', mode: 'signed' },
    { code: 'USDC', label: 'USDC', mode: 'signed' },
  ]
}

/**
 * Accepted Networks order (footer / deposit / withdraw):
 * Ethereum, BSC, Polygon, Avalanche, Arbitrum, Optimism, Base, Fantom, Cronos, Linea, Tron.
 */
export const DEPOSIT_CHAINS: DepositChainOption[] = [
  {
    id: 'ethereum',
    family: 'evm',
    label: 'Ethereum',
    description: 'MetaMask · ETH mainnet',
    icon: '/img/icon/eth-icon.png',
    balanceCode: 'ETH',
    chainId: 1,
    assets: withStables({ code: 'ETH', label: 'ETH', mode: 'native' }),
    defaultAddress: EVM_HOUSE,
  },
  {
    id: 'bsc',
    family: 'evm',
    label: 'BSC',
    description: 'BNB Smart Chain',
    icon: '/img/icon/binance-icon.png',
    balanceCode: 'BNB',
    chainId: 56,
    addChain: {
      chainName: 'BNB Smart Chain',
      nativeCurrency: { name: 'BNB', symbol: 'BNB', decimals: 18 },
      rpcUrls: ['https://bsc-dataseed.binance.org'],
      blockExplorerUrls: ['https://bscscan.com'],
    },
    assets: withStables({ code: 'BNB', label: 'BNB', mode: 'native' }),
    defaultAddress: EVM_HOUSE,
  },
  {
    id: 'polygon',
    family: 'evm',
    label: 'Polygon',
    description: 'Polygon PoS',
    icon: '/img/icon/polygon-icon.png',
    balanceCode: 'MATIC',
    chainId: 137,
    addChain: {
      chainName: 'Polygon Mainnet',
      nativeCurrency: { name: 'POL', symbol: 'POL', decimals: 18 },
      rpcUrls: ['https://polygon-rpc.com'],
      blockExplorerUrls: ['https://polygonscan.com'],
    },
    assets: withStables({ code: 'MATIC', label: 'MATIC', mode: 'native' }),
    defaultAddress: EVM_HOUSE,
  },
  {
    id: 'avalanche',
    family: 'evm',
    label: 'Avalanche',
    description: 'Avalanche C-Chain',
    icon: '/img/icon/avax-icon.png',
    balanceCode: 'AVAX',
    chainId: 43114,
    addChain: {
      chainName: 'Avalanche C-Chain',
      nativeCurrency: { name: 'AVAX', symbol: 'AVAX', decimals: 18 },
      rpcUrls: ['https://api.avax.network/ext/bc/C/rpc'],
      blockExplorerUrls: ['https://snowtrace.io'],
    },
    assets: withStables({ code: 'AVAX', label: 'AVAX', mode: 'native' }),
    defaultAddress: EVM_HOUSE,
  },
  {
    id: 'arbitrum',
    family: 'evm',
    label: 'Arbitrum',
    description: 'Arbitrum One',
    icon: '/img/icon/arbitrum-icon.svg',
    balanceCode: 'ETH',
    chainId: 42161,
    addChain: {
      chainName: 'Arbitrum One',
      nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
      rpcUrls: ['https://arb1.arbitrum.io/rpc'],
      blockExplorerUrls: ['https://arbiscan.io'],
    },
    assets: withStables({ code: 'ETH', label: 'ETH', mode: 'native' }),
    defaultAddress: EVM_HOUSE,
  },
  {
    id: 'optimism',
    family: 'evm',
    label: 'Optimism',
    description: 'OP Mainnet',
    icon: '/img/icon/optimism-icon.svg',
    balanceCode: 'ETH',
    chainId: 10,
    addChain: {
      chainName: 'OP Mainnet',
      nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
      rpcUrls: ['https://mainnet.optimism.io'],
      blockExplorerUrls: ['https://optimistic.etherscan.io'],
    },
    assets: withStables({ code: 'ETH', label: 'ETH', mode: 'native' }),
    defaultAddress: EVM_HOUSE,
  },
  {
    id: 'base',
    family: 'evm',
    label: 'Base',
    description: 'Base L2',
    icon: '/img/icon/base-icon.svg',
    balanceCode: 'ETH',
    chainId: 8453,
    addChain: {
      chainName: 'Base',
      nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
      rpcUrls: ['https://mainnet.base.org'],
      blockExplorerUrls: ['https://basescan.org'],
    },
    assets: withStables({ code: 'ETH', label: 'ETH', mode: 'native' }),
    defaultAddress: EVM_HOUSE,
  },
  {
    id: 'fantom',
    family: 'evm',
    label: 'Fantom',
    description: 'Fantom Opera',
    icon: '/img/icon/fantom-icon.svg',
    balanceCode: 'FTM',
    chainId: 250,
    addChain: {
      chainName: 'Fantom Opera',
      nativeCurrency: { name: 'Fantom', symbol: 'FTM', decimals: 18 },
      rpcUrls: ['https://rpc.ftm.tools'],
      blockExplorerUrls: ['https://ftmscan.com'],
    },
    assets: withStables({ code: 'FTM', label: 'FTM', mode: 'native' }),
    defaultAddress: EVM_HOUSE,
  },
  {
    id: 'cronos',
    family: 'evm',
    label: 'Cronos',
    description: 'Cronos mainnet',
    icon: '/img/icon/cronos-icon.svg',
    balanceCode: 'CRO',
    chainId: 25,
    addChain: {
      chainName: 'Cronos Mainnet',
      nativeCurrency: { name: 'CRO', symbol: 'CRO', decimals: 18 },
      rpcUrls: ['https://evm.cronos.org'],
      blockExplorerUrls: ['https://cronoscan.com'],
    },
    assets: withStables({ code: 'CRO', label: 'CRO', mode: 'native' }),
    defaultAddress: EVM_HOUSE,
  },
  {
    id: 'linea',
    family: 'evm',
    label: 'Linea',
    description: 'Linea L2',
    icon: '/img/icon/linea-icon.svg',
    balanceCode: 'ETH',
    chainId: 59144,
    addChain: {
      chainName: 'Linea Mainnet',
      nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
      rpcUrls: ['https://rpc.linea.build'],
      blockExplorerUrls: ['https://lineascan.build'],
    },
    assets: withStables({ code: 'ETH', label: 'ETH', mode: 'native' }),
    defaultAddress: EVM_HOUSE,
  },
  {
    id: 'tron',
    family: 'tron',
    label: 'Tron',
    description: 'TronLink · Tron wallets',
    icon: '/img/icon/trx-icon.png',
    balanceCode: 'TRX',
    assets: withStables({ code: 'TRX', label: 'TRX', mode: 'native' }),
    defaultAddress: TRON_HOUSE,
  },
]

export function getDepositChain(id: DepositNetworkId): DepositChainOption {
  const chain = DEPOSIT_CHAINS.find((c) => c.id === id)
  if (!chain) throw new Error(`Unknown deposit network: ${id}`)
  return chain
}

/** Auth WalletConnect picker — one EVM entry + Tron. */
export const WALLET_CONNECT_OPTIONS: DepositChainOption[] = [
  {
    ...getDepositChain('ethereum'),
    label: 'EVM WalletConnect',
    description: 'MetaMask & EVM wallets',
    icon: '/img/icon/WalletConnect.png',
  },
  {
    ...getDepositChain('tron'),
    label: 'Tron WalletConnect',
    description: 'TronLink & Tron wallets',
    icon: '/img/icon/WalletConnect.png',
  },
]

export function depositAddress(family: WalletFamily): string {
  if (typeof process !== 'undefined') {
    if (family === 'evm' && process.env.NEXT_PUBLIC_DEPOSIT_EVM_ADDRESS) {
      return process.env.NEXT_PUBLIC_DEPOSIT_EVM_ADDRESS
    }
    if (family === 'tron' && process.env.NEXT_PUBLIC_DEPOSIT_TRON_ADDRESS) {
      return process.env.NEXT_PUBLIC_DEPOSIT_TRON_ADDRESS
    }
  }
  return DEPOSIT_CHAINS.find((c) => c.family === family)!.defaultAddress
}

export function isDepositCurrency(family: WalletFamily, code: string): boolean {
  return DEPOSIT_CHAINS.some((c) => c.family === family && c.assets.some((a) => a.code === code))
}
