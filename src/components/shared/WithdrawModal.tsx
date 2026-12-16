'use client'

import { useEffect, useState } from 'react'
import { Check, Loader2, ShieldCheck } from 'lucide-react'
import { CoinIcon } from '@/components/art/Icons'
import { Button } from '@/components/ui/Button'
import { WalletModalLayout, WalletNetworkButton } from '@/components/shared/WalletModalLayout'
import {
  connectEvm,
  connectTron,
  shortAddress,
  signEvmMessage,
  signTronMessage,
} from '@/lib/browser-wallet'
import {
  DEPOSIT_CHAINS,
  WALLET_CONNECT_OPTIONS,
  type DepositChainOption,
  type WalletFamily,
} from '@/lib/deposit-chains'
import { buildWithdrawChallenge } from '@/lib/withdraw-verify'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { cn } from '@/lib/utils'

type Step = 'network' | 'form'

function withdrawalAssets(family: WalletFamily) {
  return [...new Set(DEPOSIT_CHAINS.filter((chain) => chain.family === family)
    .flatMap((chain) => chain.assets.map((asset) => asset.code)))]
}

export function WithdrawModal() {
  const {
    user,
    balances,
    withdrawOpen,
    closeWithdraw,
    openAuth,
    refresh,
    setBalance,
  } = useSession()

  const [step, setStep] = useState<Step>('network')
  const [wallet, setWallet] = useState<DepositChainOption | null>(null)
  const [address, setAddress] = useState<string | null>(null)
  const [currency, setCurrency] = useState('USDT')
  const [amount, setAmount] = useState('')
  const [verified, setVerified] = useState(false)
  const [proof, setProof] = useState<{ message: string; signature: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const available = balances[currency] ?? '0'
  const assets = wallet ? withdrawalAssets(wallet.family) : []

  useEffect(() => {
    if (!withdrawOpen) {
      setStep('network')
      setWallet(null)
      setAddress(null)
      setAmount('')
      setVerified(false)
      setProof(null)
      setBusy(false)
      setError(null)
    }
  }, [withdrawOpen])

  if (!withdrawOpen) return null

  async function pickNetwork(option: DepositChainOption) {
    if (!user) {
      closeWithdraw()
      openAuth('login')
      return
    }
    setBusy(true)
    setVerified(false)
    setProof(null)
    try {
      const connected = option.family === 'evm' ? await connectEvm() : await connectTron()
      setWallet(option)
      setAddress(connected)
      setCurrency(option.assets[0]!.code)
      setAmount('')
      setStep('form')
      toast.success(`Connected ${shortAddress(connected)} · ${option.label}`)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function verifyWallet() {
    if (!user || !wallet || !address) return
    const trimmed = amount.trim()
    if (!/^\d+(\.\d+)?$/.test(trimmed) || Number(trimmed) <= 0) {
      toast.error('Enter a valid amount before verifying')
      return
    }

    setBusy(true)
    try {
      const message = buildWithdrawChallenge({
        amount: trimmed,
        currency,
        address,
        family: wallet.family,
      })
      const signature =
        wallet.family === 'evm'
          ? await signEvmMessage(address, message)
          : await signTronMessage(message)
      setProof({ message, signature })
      setVerified(true)
      toast.success('Wallet verified')
    } catch (err) {
      setVerified(false)
      setProof(null)
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function submit() {
    if (!user || !wallet || !address) {
      closeWithdraw()
      openAuth('login')
      return
    }
    if (!verified || !proof) {
      toast.error('Verify with your wallet first')
      return
    }

    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/wallet/withdraw', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          currency,
          amount: amount.trim(),
          family: wallet.family,
          address,
          message: proof.message,
          signature: proof.signature,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Withdrawal failed')
      toast.success(`Withdrew ${data.withdrawn} ${currency} → ${shortAddress(address)}`)
      setBalance(currency, data.balance)
      await refresh()
      closeWithdraw()
    } catch (err) {
      const msg = (err as Error).message
      setError(msg)
      toast.error(msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <WalletModalLayout
      titleId="withdraw-title"
      title="Withdraw"
      prompt={step === 'network' ? 'Select your network' : 'Sign, then withdraw to your connected wallet'}
      onClose={closeWithdraw}
    >
      <div className="mt-3 sm:mt-5">
        {step === 'network' ? (
          <div className="space-y-3">
            <div className="grid gap-[10px]">
              {WALLET_CONNECT_OPTIONS.map((option) => (
                <WalletNetworkButton
                  key={option.id}
                  option={option}
                  disabled={busy}
                  onClick={() => void pickNetwork(option)}
                />
              ))}
            </div>
            {busy && (
              <p role="status" className="flex items-center justify-center gap-2 text-xs text-muted">
                <Loader2 className="size-3.5 animate-spin" />
                Waiting for wallet…
              </p>
            )}
          </div>
        ) : (
          wallet &&
          address && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl bg-[#283548] px-3 py-2.5 text-xs">
                <span className="inline-flex items-center gap-2 text-muted">
                  <img src={wallet.icon} alt="" className="size-5 object-contain" />
                  {wallet.family === 'evm' ? 'EVM wallet' : 'Tron wallet'} connected
                </span>
                <span className="font-mono font-semibold text-brand">{shortAddress(address)}</span>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-muted">Asset</p>
                <div className="grid grid-cols-2 gap-2">
                  {assets.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        setCurrency(code)
                        setVerified(false)
                        setProof(null)
                      }}
                      className={cn(
                        'inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold transition-colors',
                        code === currency
                          ? 'bz-play text-white'
                          : 'bg-[#283548] text-muted hover:text-ink',
                      )}
                    >
                      <CoinIcon code={code} className="size-5" />
                      {code}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-muted">
                  <label htmlFor="withdraw-modal-amount">Amount</label>
                  <button
                    type="button"
                    className="text-brand hover:underline"
                    onClick={() => {
                      setAmount(available)
                      setVerified(false)
                      setProof(null)
                    }}
                  >
                    Available {available} {currency}
                  </button>
                </div>
                <div className="flex items-center rounded-xl border border-[#334155] bg-[#283548] pr-3 focus-within:border-brand/50">
                  <input
                    id="withdraw-modal-amount"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value)
                      setVerified(false)
                      setProof(null)
                    }}
                    inputMode="decimal"
                    placeholder="0.00"
                    className="tabular h-11 w-full bg-transparent px-3 text-sm outline-none"
                  />
                  <span className="text-xs font-bold text-muted">{currency}</span>
                </div>
              </div>

              <div className="rounded-xl bg-[#283548] p-3">
                <p className="mb-1 text-[11px] text-muted">Destination (connected wallet)</p>
                <p className="break-all font-mono text-[11px] text-white">{address}</p>
              </div>

              <div
                className={cn(
                  'rounded-xl border px-3 py-3 text-xs',
                  verified
                    ? 'border-brand/40 bg-brand/15 text-white'
                    : 'border-[#334155] bg-[#283548] text-muted',
                )}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 font-semibold">
                    {verified ? (
                      <Check className="size-4 text-brand" />
                    ) : (
                      <ShieldCheck className="size-4" />
                    )}
                    {verified ? 'Wallet ownership verified' : 'Sign to verify wallet ownership'}
                  </span>
                  {!verified && (
                    <Button
                      type="button"
                      size="sm"
                      loading={busy}
                      disabled={!amount}
                      onClick={() => void verifyWallet()}
                      className="bz-play text-white hover:opacity-90"
                    >
                      Verify
                    </Button>
                  )}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-faint">
                  Your wallet must sign a one-time challenge before funds can leave this account.
                </p>
              </div>

              {error && (
                <p className="rounded-lg border border-danger/35 bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
                  {error}
                </p>
              )}

              <Button
                size="lg"
                loading={busy}
                disabled={!amount || !verified}
                onClick={() => void submit()}
                className="w-full bz-play text-white hover:opacity-90"
              >
                Withdraw {currency}
              </Button>

              <button
                type="button"
                onClick={() => {
                  setStep('network')
                  setWallet(null)
                  setAddress(null)
                  setVerified(false)
                  setProof(null)
                  setAmount('')
                }}
                className="w-full text-center text-xs font-semibold text-muted hover:text-ink"
              >
                Switch wallet
              </button>
            </div>
          )
        )}
      </div>
    </WalletModalLayout>
  )
}
