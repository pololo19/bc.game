'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, Loader2, ShieldCheck, Wallet, X } from 'lucide-react'
import { CoinIcon } from '@/components/art/Icons'
import { Button } from '@/components/ui/Button'
import {
  connectEvm,
  connectTron,
  shortAddress,
  signEvmMessage,
  signTronMessage,
} from '@/lib/browser-wallet'
import {
  DEPOSIT_CHAINS,
  type DepositChainOption,
  type DepositNetworkId,
} from '@/lib/deposit-chains'
import { buildWithdrawChallenge } from '@/lib/withdraw-verify'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { cn } from '@/lib/utils'

type Step = 'network' | 'form'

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
  const [networkId, setNetworkId] = useState<DepositNetworkId | null>(null)
  const [address, setAddress] = useState<string | null>(null)
  const [currency, setCurrency] = useState('USDT')
  const [amount, setAmount] = useState('')
  const [verified, setVerified] = useState(false)
  const [proof, setProof] = useState<{ message: string; signature: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const chain = useMemo(
    () => DEPOSIT_CHAINS.find((c) => c.id === networkId) ?? null,
    [networkId],
  )
  const available = balances[currency] ?? '0'
  const assets = chain?.assets ?? []

  useEffect(() => {
    if (!withdrawOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeWithdraw()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [withdrawOpen, closeWithdraw])

  useEffect(() => {
    if (!withdrawOpen) {
      setStep('network')
      setNetworkId(null)
      setAddress(null)
      setAmount('')
      setVerified(false)
      setProof(null)
      setBusy(false)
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
      const connected =
        option.family === 'evm'
          ? await connectEvm({
              chainId: option.chainId,
              addChain: option.addChain,
            })
          : await connectTron()
      setNetworkId(option.id)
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
    if (!user || !chain || !address) return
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
        family: chain.family,
      })
      const signature =
        chain.family === 'evm'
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
    if (!user || !chain || !address) {
      closeWithdraw()
      openAuth('login')
      return
    }
    if (!verified || !proof) {
      toast.error('Verify with your wallet first')
      return
    }

    setBusy(true)
    try {
      const res = await fetch('/api/wallet/withdraw', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          currency,
          amount: amount.trim(),
          family: chain.family,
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
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-[#06101f]/80" onClick={closeWithdraw} aria-hidden />
      <div className="relative flex min-h-full items-end justify-center p-0 sm:items-center sm:p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Withdraw"
          className="relative w-full max-w-md overflow-hidden rounded-t-2xl bg-[#0c2442] text-white shadow-2xl sm:rounded-2xl"
        >
          <header className="flex items-center justify-between border-b border-[#1e3a5f] px-5 py-4">
            <div>
              <h2 className="text-base font-bold">Withdraw</h2>
              <p className="text-xs text-muted">
                {step === 'network'
                  ? 'Connect a wallet to verify ownership'
                  : 'Sign, then withdraw to your connected wallet'}
              </p>
            </div>
            <button
              type="button"
              onClick={closeWithdraw}
              aria-label="Close"
              className="rounded-lg p-2 text-muted hover:bg-[#12365a] hover:text-ink"
            >
              <X className="size-4" />
            </button>
          </header>

          <div className="max-h-[min(80vh,640px)] space-y-4 overflow-y-auto p-5">
            {step === 'network' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {DEPOSIT_CHAINS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void pickNetwork(option)}
                      title={option.description}
                      className="flex flex-col items-center gap-2 rounded-2xl border border-[#1e3a5f] bg-[#12365a] px-2 py-3 text-center transition-colors hover:border-brand/50 hover:bg-[#1a4570] disabled:opacity-60"
                    >
                      <span className="grid size-10 place-items-center rounded-full bg-[#1a3f63]">
                        <img src={option.icon} alt="" className="size-7 object-contain" />
                      </span>
                      <span className="text-[11px] font-bold leading-tight text-white">{option.label}</span>
                    </button>
                  ))}
                </div>
                {busy ? (
                  <p className="flex items-center justify-center gap-2 text-xs text-muted">
                    <Loader2 className="size-3.5 animate-spin" />
                    Waiting for wallet…
                  </p>
                ) : (
                  <p className="flex items-center justify-center gap-1.5 text-[11px] text-faint">
                    <Wallet className="size-3.5 text-brand" />
                    MetaMask for EVM · TronLink for Tron
                  </p>
                )}
              </div>
            ) : (
              chain &&
              address && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-xl bg-[#12365a] px-3 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-2 text-muted">
                      <img src={chain.icon} alt="" className="size-5 object-contain" />
                      {chain.label} connected
                    </span>
                    <span className="font-mono font-semibold text-brand">{shortAddress(address)}</span>
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-semibold text-muted">Asset</p>
                    <div className="grid grid-cols-2 gap-2">
                      {assets.map((item) => (
                        <button
                          key={item.code}
                          type="button"
                          onClick={() => {
                            setCurrency(item.code)
                            setVerified(false)
                            setProof(null)
                          }}
                          className={cn(
                            'inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold transition-colors',
                            item.code === currency
                              ? 'bz-play text-white'
                              : 'bg-[#12365a] text-muted hover:text-ink',
                          )}
                        >
                          <CoinIcon code={item.code} className="size-5" />
                          {item.code}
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
                    <div className="flex items-center rounded-xl border border-[#1e3a5f] bg-[#12365a] pr-3 focus-within:border-brand/50">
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

                  <div className="rounded-xl bg-[#12365a] p-3">
                    <p className="mb-1 text-[11px] text-muted">Destination (connected wallet)</p>
                    <p className="break-all font-mono text-[11px] text-white">{address}</p>
                  </div>

                  <div
                    className={cn(
                      'rounded-xl border px-3 py-3 text-xs',
                      verified
                        ? 'border-brand/40 bg-brand/15 text-white'
                        : 'border-[#1e3a5f] bg-[#12365a] text-muted',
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
                      setNetworkId(null)
                      setAddress(null)
                      setVerified(false)
                      setProof(null)
                      setAmount('')
                    }}
                    className="w-full text-center text-xs font-semibold text-muted hover:text-ink"
                  >
                    Switch network
                  </button>
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
