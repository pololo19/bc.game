'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import QRCode from 'qrcode'
import { ArrowLeft, Check, ChevronDown, ChevronRight, Copy, Gift, Search, Wallet } from 'lucide-react'
import { CoinIcon } from '@/components/art/Icons'
import { WalletModalLayout, WalletNetworkButton } from '@/components/shared/WalletModalLayout'
import {
  DEPOSIT_CHAINS,
  WALLET_CONNECT_OPTIONS,
  depositAddress,
  type DepositChainOption,
} from '@/lib/deposit-chains'
import { getCurrency } from '@/lib/currencies'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { cn } from '@/lib/utils'
import { depositBonusPct, isXmas } from '@/lib/xmas'

const COPY = {
  deposit: { title: 'Deposit', prompt: 'Choose how you want to deposit' },
  login: { title: 'Sign in with WalletConnect', prompt: 'Select a wallet network to sign in' },
  register: { title: 'Sign up with WalletConnect', prompt: 'Select a wallet network to create an account' },
}

const FEATURED = ['USDT', 'BNB', 'ETH', 'USDC'] as const
const MIN_BONUS_USD = 10

type DepositView = 'methods' | 'address'

function networkStandard(chain: DepositChainOption): string {
  if (chain.family === 'tron') return 'TRC20'
  if (chain.family === 'solana') return 'SPL'
  if (chain.family === 'bitcoin') return 'BTC'
  if (chain.family === 'stellar') return 'Stellar'
  if (chain.id === 'bsc') return 'BEP20'
  return 'ERC20'
}

function networkLabel(chain: DepositChainOption): string {
  return `${chain.label} (${networkStandard(chain)})`
}

function currenciesForDeposits(): string[] {
  const codes = new Set<string>()
  for (const chain of DEPOSIT_CHAINS) {
    for (const asset of chain.assets) codes.add(asset.code)
  }
  const featured = FEATURED.filter((code) => codes.has(code))
  const rest = [...codes].filter((code) => !featured.includes(code as (typeof FEATURED)[number]))
  return [...featured, ...rest]
}

function chainsForCurrency(code: string): DepositChainOption[] {
  return DEPOSIT_CHAINS.filter((chain) => chain.assets.some((asset) => asset.code === code))
}

export function DepositModal() {
  const { depositOpen, depositContext, closeDeposit } = useSession()
  const [view, setView] = useState<DepositView>('methods')

  useEffect(() => {
    if (!depositOpen) setView('methods')
  }, [depositOpen])

  if (!depositOpen) return null

  const isDeposit = depositContext === 'deposit'
  const { title, prompt } = COPY[depositContext]
  const onChain = isDeposit && view === 'address'
  const bonusPct = depositBonusPct()
  const xmas = isXmas()

  return (
    <WalletModalLayout
      titleId="deposit-title"
      title={onChain ? 'On-chain deposit' : title}
      prompt={onChain ? '' : prompt}
      onClose={closeDeposit}
      full={onChain}
      artFooter={
        isDeposit ? (
          <div className="hidden sm:block">
            <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#7CE6FF]">
              {xmas ? 'Christmas deposit bonus' : 'First deposit bonus'}
            </p>
            <p className="mt-1 bg-gradient-to-r from-[#FFF6C2] via-[#FFE08A] to-[#F5C518] bg-clip-text text-[40px] font-black leading-none tracking-tight text-transparent drop-shadow-[0_0_24px_rgba(245,197,24,0.35)]">
              +{bonusPct}%
            </p>
            <p className="mt-1 text-sm font-semibold uppercase tracking-[0.18em] text-white">Deposit rewards</p>
          </div>
        ) : undefined
      }
    >
      {onChain ? (
        <OnChainDeposit onBack={() => setView('methods')} />
      ) : (
        <div className="mt-3 grid gap-[10px] sm:mt-5">
          {isDeposit ? (
            <>
              <div className="flex items-center gap-2 rounded-xl border border-[#00BAE6]/25 bg-[#00BAE6]/10 px-3 py-2.5 text-[12px] font-medium text-[#7CE6FF]">
                <Gift className="size-4 shrink-0 text-[#F5C518]" />
                <span>
                  Get <span className="font-bold text-[#FFE08A]">+{bonusPct}%</span> rewards on your deposit
                  {xmas ? ' · Christmas extra included' : ''}
                </span>
              </div>
              {WALLET_CONNECT_OPTIONS.map((option) => (
                <WalletNetworkButton
                  key={option.id}
                  option={option}
                  data-network={option.id}
                  className={option.family === 'evm' ? 'cnnctAprBtn' : 'tron-cnnctAprBtn'}
                />
              ))}
              <button
                type="button"
                onClick={() => setView('address')}
                className="flex w-full items-center gap-3 rounded-xl border border-transparent bg-[#283548] px-[15px] py-3 text-left transition-colors hover:border-[#38BDF8] focus-visible:border-[#38BDF8] focus-visible:outline-none"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand/15 text-brand">
                  <Wallet className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">On-chain deposit</span>
                  <span className="mt-0.5 block text-xs text-[#98A7B5]">Send crypto to a network address</span>
                </span>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-[#38BDF8]" />
              </button>
            </>
          ) : (
            WALLET_CONNECT_OPTIONS.map((option) => (
              <WalletNetworkButton
                key={option.id}
                option={option}
                data-network={option.id}
                className={option.family === 'evm' ? 'cnnctAprBtn' : 'tron-cnnctAprBtn'}
              />
            ))
          )}
        </div>
      )}
    </WalletModalLayout>
  )
}

function currencyName(code: string): string {
  try {
    return getCurrency(code).name
  } catch {
    return code
  }
}

function OnChainDeposit({ onBack }: { onBack: () => void }) {
  const allCurrencies = useMemo(() => currenciesForDeposits(), [])
  const [currency, setCurrency] = useState(allCurrencies[0] ?? 'USDT')
  const [networkId, setNetworkId] = useState(chainsForCurrency(allCurrencies[0] ?? 'USDT')[0]?.id ?? 'ethereum')
  const [currencyOpen, setCurrencyOpen] = useState(false)
  const [networkOpen, setNetworkOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const networks = useMemo(() => chainsForCurrency(currency), [currency])
  const chain = networks.find((item) => item.id === networkId) ?? networks[0]
  const address = chain ? depositAddress(chain.id, currency) : ''
  const featured = allCurrencies.filter((code) => FEATURED.includes(code as (typeof FEATURED)[number]))
  const extra = allCurrencies.filter((code) => !FEATURED.includes(code as (typeof FEATURED)[number]))
  const bonusPct = depositBonusPct()

  useEffect(() => {
    if (!networks.some((item) => item.id === networkId) && networks[0]) {
      setNetworkId(networks[0].id)
    }
  }, [networks, networkId])

  const minAmount = useMemo(() => {
    try {
      const rate = getCurrency(currency).usdRate
      const native = MIN_BONUS_USD / rate
      const decimals = Math.min(getCurrency(currency).displayDecimals, 8)
      return native.toFixed(decimals).replace(/\.?0+$/, '') || String(native)
    } catch {
      return String(MIN_BONUS_USD)
    }
  }, [currency])

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
      toast.success('Address copied')
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      toast.error('Could not copy address')
    }
  }

  function pickCurrency(code: string) {
    setCurrency(code)
    setCurrencyOpen(false)
    const next = chainsForCurrency(code)
    if (!next.some((item) => item.id === networkId) && next[0]) setNetworkId(next[0].id)
  }

  if (!chain) return null

  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-white"
      >
        <ArrowLeft className="size-3.5" />
        Back
      </button>

      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {featured.map((code) => {
          const on = code === currency
          return (
            <button
              key={code}
              type="button"
              onClick={() => pickCurrency(code)}
              className={cn(
                'inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold transition-colors',
                on
                  ? 'border-brand bg-brand/10 text-white'
                  : 'border-transparent bg-[#283548] text-[#98A7B5] hover:text-white',
              )}
            >
              <CoinIcon code={code} className="size-6" />
              {code}
            </button>
          )
        })}
        {extra.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setCurrencyOpen(true)
              setNetworkOpen(false)
            }}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#283548] px-3 py-2 text-sm font-semibold text-[#98A7B5] hover:text-white"
          >
            <span className="flex items-center -space-x-1.5">
              {extra.slice(0, 3).map((code) => (
                <CoinIcon key={code} code={code} className="size-6 rounded-full ring-2 ring-[#283548]" />
              ))}
            </span>
            More
            <ChevronRight className="size-3.5" />
          </button>
        )}
      </div>

      <div className="relative mt-3 grid grid-cols-2 gap-2.5">
        <SearchSelect
          label="Currency"
          open={currencyOpen}
          onToggle={() => {
            setCurrencyOpen((v) => !v)
            setNetworkOpen(false)
          }}
          onClose={() => setCurrencyOpen(false)}
          icon={<CoinIcon code={currency} className="size-7" />}
          value={currency}
          searchPlaceholder="Search"
          options={allCurrencies.map((code) => ({
            id: code,
            label: code,
            detail: currencyName(code),
            icon: <CoinIcon code={code} className="size-8" />,
            active: code === currency,
          }))}
          onPick={(id) => pickCurrency(id)}
        />

        <SearchSelect
          label="Network"
          open={networkOpen}
          onToggle={() => {
            setNetworkOpen((v) => !v)
            setCurrencyOpen(false)
          }}
          onClose={() => setNetworkOpen(false)}
          icon={<img src={chain.icon} alt="" className="size-7 object-contain" />}
          value={networkLabel(chain)}
          searchPlaceholder="Search"
          options={networks.map((item) => ({
            id: item.id,
            label: item.label,
            detail: networkStandard(item),
            icon: <img src={item.icon} alt="" className="size-8 object-contain" />,
            active: item.id === chain.id,
          }))}
          onPick={(id) => {
            setNetworkId(id as typeof networkId)
            setNetworkOpen(false)
          }}
        />
      </div>

      <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#3a2a12] px-3 py-2.5 text-[12px] font-medium text-[#ffb347]">
        <Gift className="size-4 shrink-0" />
        <span>
          Get extra <span className="font-bold text-[#ff9a3d]">{bonusPct}%</span> bonus on min. {minAmount} {currency}{' '}
          deposit
        </span>
      </div>

      <DepositQr value={address} currency={currency} />

      <p className="mt-5 text-xs font-semibold text-[#98A7B5]">Deposit address</p>
      <div className="mt-1.5 flex items-center gap-2 rounded-xl bg-[#151b24] px-3 py-2.5">
        <code className="min-w-0 flex-1 truncate text-[13px] font-semibold text-brand">{address}</code>
        <button
          type="button"
          onClick={() => void copyAddress()}
          aria-label="Copy deposit address"
          className="grid size-8 shrink-0 place-items-center rounded-lg text-[#98A7B5] hover:bg-white/5 hover:text-white"
        >
          {copied ? <Check className="size-4 text-brand" /> : <Copy className="size-4" />}
        </button>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-[#6b7280]">
        Only send {currency} on {networkLabel(chain)}. Assets sent on the wrong network cannot be recovered.
      </p>
    </div>
  )
}

function DepositQr({ value, currency }: { value: string; currency: string }) {
  const [src, setSrc] = useState('')

  useEffect(() => {
    if (!value) {
      setSrc('')
      return
    }
    let cancelled = false
    void QRCode.toDataURL(value, {
      width: 440,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#111111', light: '#ffffff' },
    }).then((url) => {
      if (!cancelled) setSrc(url)
    })
    return () => {
      cancelled = true
    }
  }, [value])

  return (
    <div className="mt-5 flex justify-center">
      <div className="relative rounded-2xl bg-white p-3 shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
        {src ? (
          <img src={src} alt={`${currency} deposit QR`} width={180} height={180} className="size-[180px]" />
        ) : (
          <div className="size-[180px] rounded-lg bg-[#f3f4f6]" aria-hidden />
        )}
        <span className="absolute left-1/2 top-1/2 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-white bg-[#1D293B] shadow">
          <CoinIcon code={currency} className="size-8" />
        </span>
      </div>
    </div>
  )
}

function SearchSelect({
  label,
  value,
  icon,
  open,
  onToggle,
  onClose,
  searchPlaceholder,
  options,
  onPick,
}: {
  label: string
  value: string
  icon: ReactNode
  open: boolean
  onToggle: () => void
  onClose: () => void
  searchPlaceholder: string
  options: { id: string; label: string; detail?: string; icon: ReactNode; active: boolean }[]
  onPick: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const filtered = options.filter((option) => {
    const hay = `${option.label} ${option.detail ?? ''} ${option.id}`.toLowerCase()
    return hay.includes(query.trim().toLowerCase())
  })

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  return (
    <div className="relative min-w-0">
      <p className="mb-1.5 text-xs font-semibold text-[#98A7B5]">{label}</p>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn(
          'flex h-11 w-full items-center gap-2 rounded-xl bg-[#151b24] px-3 text-left text-sm font-semibold',
          open && 'ring-1 ring-brand/50',
        )}
      >
        <span className="shrink-0">{icon}</span>
        <span className="min-w-0 flex-1 truncate">{value}</span>
        <ChevronDown className={cn('size-4 shrink-0 text-[#98A7B5]', open && 'rotate-180')} />
      </button>
      {open && (
        <>
          <button type="button" className="fixed inset-0 z-20 cursor-default" aria-label="Close" onClick={onClose} />
          <div className="absolute z-30 mt-1.5 w-[min(100%,18rem)] min-w-full overflow-hidden rounded-xl border border-white/8 bg-[#1a232e] shadow-[0_16px_40px_rgba(0,0,0,0.45)]">
            <div className="border-b border-white/8 p-2">
              <label className="flex h-9 items-center gap-2 rounded-lg bg-[#151b24] px-2.5">
                <Search className="size-3.5 shrink-0 text-[#6b7280]" />
                <input
                  autoFocus
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={searchPlaceholder}
                  className="h-full w-full bg-transparent text-sm text-white outline-none placeholder:text-[#6b7280]"
                />
              </label>
            </div>
            <div className="max-h-56 overflow-y-auto p-1">
              {filtered.length === 0 && (
                <p className="px-3 py-6 text-center text-xs text-[#6b7280]">No matches</p>
              )}
              {filtered.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onPick(option.id)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left hover:bg-[#283548]',
                    option.active && 'bg-[#283548]',
                  )}
                >
                  <span className="grid size-9 shrink-0 place-items-center">{option.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-white">{option.label}</span>
                    {option.detail ? (
                      <span className="block truncate text-[11px] text-[#98A7B5]">{option.detail}</span>
                    ) : null}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
