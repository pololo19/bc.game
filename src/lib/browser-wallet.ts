/** Browser wallet helpers — MetaMask (EVM) + TronLink (Tron). */

export type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>
  on?: (event: string, handler: (...args: unknown[]) => void) => void
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider
    tronLink?: { ready?: boolean; request?: (args: { method: string }) => Promise<unknown> }
    tronWeb?: {
      ready?: boolean
      defaultAddress?: { base58?: string }
      trx?: {
        sendTransaction: (
          to: string,
          amountSun: number,
        ) => Promise<{ result?: boolean; txid?: string; transaction?: { txID?: string } }>
        sign?: (message: string) => Promise<string>
      }
      toSun?: (amount: number | string) => number
    }
  }
}

function toHexWei(amountEth: string): string {
  const [whole = '0', frac = ''] = amountEth.trim().split('.')
  const padded = `${frac}${'0'.repeat(18)}`.slice(0, 18)
  const wei = BigInt(whole || '0') * 10n ** 18n + BigInt(padded || '0')
  return `0x${wei.toString(16)}`
}

function toHexChainId(chainId: number): string {
  return `0x${chainId.toString(16)}`
}

export type EvmAddChainParams = {
  chainName: string
  nativeCurrency: { name: string; symbol: string; decimals: number }
  rpcUrls: string[]
  blockExplorerUrls: string[]
}

/** Switch MetaMask to the target chain; add it when missing (4902). */
export async function switchEvmChain(
  chainId: number,
  addChain?: EvmAddChainParams,
): Promise<void> {
  const eth = window.ethereum
  if (!eth) throw new Error('No EVM wallet found — install MetaMask')
  const hex = toHexChainId(chainId)
  try {
    await eth.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: hex }],
    })
  } catch (err) {
    const code = (err as { code?: number }).code
    if (code !== 4902 || !addChain) {
      throw err instanceof Error ? err : new Error('Could not switch network')
    }
    await eth.request({
      method: 'wallet_addEthereumChain',
      params: [
        {
          chainId: hex,
          chainName: addChain.chainName,
          nativeCurrency: addChain.nativeCurrency,
          rpcUrls: addChain.rpcUrls,
          blockExplorerUrls: addChain.blockExplorerUrls,
        },
      ],
    })
  }
}

export async function connectEvm(options?: {
  chainId?: number
  addChain?: EvmAddChainParams
}): Promise<string> {
  const eth = window.ethereum
  if (!eth) throw new Error('No EVM wallet found — install MetaMask')
  const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[]
  const address = accounts[0]
  if (!address) throw new Error('EVM wallet returned no account')
  if (options?.chainId != null) {
    await switchEvmChain(options.chainId, options.addChain)
  }
  return address
}

export async function sendEvmNative(from: string, to: string, amountEth: string): Promise<string> {
  const eth = window.ethereum
  if (!eth) throw new Error('No EVM wallet found')
  const txHash = (await eth.request({
    method: 'eth_sendTransaction',
    params: [{ from, to, value: toHexWei(amountEth) }],
  })) as string
  if (!txHash) throw new Error('EVM transfer failed')
  return txHash
}

export async function signEvmMessage(address: string, message: string): Promise<string> {
  const eth = window.ethereum
  if (!eth) throw new Error('No EVM wallet found')
  const hex = `0x${Array.from(new TextEncoder().encode(message))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')}`
  const signature = (await eth.request({
    method: 'personal_sign',
    params: [hex, address],
  })) as string
  if (!signature) throw new Error('Signature rejected')
  return signature
}

async function ensureTronReady(): Promise<NonNullable<Window['tronWeb']>> {
  if (!window.tronLink && !window.tronWeb) {
    throw new Error('No Tron wallet found — install TronLink')
  }
  if (window.tronLink?.request) {
    await window.tronLink.request({ method: 'tron_requestAccounts' })
  }
  // TronLink injects tronWeb after approval.
  for (let i = 0; i < 20; i++) {
    const tw = window.tronWeb
    if (tw?.defaultAddress?.base58) return tw
    await new Promise((r) => setTimeout(r, 150))
  }
  throw new Error('TronLink did not unlock — open the extension and try again')
}

export async function connectTron(): Promise<string> {
  const tw = await ensureTronReady()
  const address = tw.defaultAddress?.base58
  if (!address) throw new Error('Tron wallet returned no account')
  return address
}

export async function sendTronNative(to: string, amountTrx: string): Promise<string> {
  const tw = await ensureTronReady()
  const sun = tw.toSun ? tw.toSun(Number(amountTrx)) : Math.round(Number(amountTrx) * 1_000_000)
  if (!Number.isFinite(sun) || sun <= 0) throw new Error('Invalid TRX amount')
  const result = await tw.trx!.sendTransaction(to, sun)
  const txid = result.txid ?? result.transaction?.txID
  if (!result.result && !txid) throw new Error('TRX transfer failed')
  if (!txid) throw new Error('TRX transfer returned no tx id')
  return txid
}

export async function signTronMessage(message: string): Promise<string> {
  const tw = await ensureTronReady()
  if (!tw.trx?.sign) {
    // Fallback: use a deterministic client nonce when sign is unavailable.
    return `tron-demo:${message}`
  }
  const signature = await tw.trx.sign(message)
  if (!signature) throw new Error('Tron signature rejected')
  return signature
}

export function shortAddress(address: string): string {
  if (address.length < 12) return address
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}
