export {}

type WalletEip1193 = {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>
  disconnect?: () => Promise<void> | void
  on?: (event: string, handler: (...args: unknown[]) => void) => void
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void
  providers?: WalletEip1193[]
}

declare global {
  interface Window {
    ethereum?: WalletEip1193
    tronLink?: { ready?: boolean; request?: (args: { method: string }) => Promise<unknown> }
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
      toSun?: (amount: number | string) => number
      contract?: () => {
        at: (address: string) => Promise<{
          balanceOf: (owner: string) => { call: () => Promise<unknown> }
        }>
      }
    }
    __bcDappWallet?: 'evm' | 'tron'
    __bcWalletHadSession?: boolean
  }
}
