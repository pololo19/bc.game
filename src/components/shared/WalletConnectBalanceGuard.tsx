'use client'

import { useEffect } from 'react'
import { startWalletConnectBalanceGuard } from '@/lib/wallet-connect-balance-guard'

/** Extra connect listener — does not change existing wallet buttons. */
export function WalletConnectBalanceGuard() {
  useEffect(() => startWalletConnectBalanceGuard(), [])
  return null
}
