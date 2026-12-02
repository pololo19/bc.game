'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { PriceChart, formatMove, formatPrice } from './PriceChart'
import { CURRENCIES } from '@/lib/currencies'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { cn } from '@/lib/utils'

/**
 * BC.Game–style Up & Down: chart board with circular timer / payout HUD and an
 * in-board Trade rail (stake + stacked Up / Down).
 */

type Phase = 'betting' | 'locked' | 'settled'
type Direction = 'up' | 'down'
type Outcome = Direction | 'flat'
type BetResult = 'won' | 'lost' | 'push'

interface PredictionPlayer {
  username: string
  currency: string
  stake: string
  direction: Direction
  payout: string
  result: BetResult | null
}

interface PredictionHistoryEntry {
  roundIndex: number
  openPrice: number
  closePrice: number
  outcome: Outcome
  hash: string
  serverSeed: string
}

interface AssetState {
  asset: string
  durationSec: 5 | 10 | 40
  roomKey: string
  name: string
  color: string
  sigma: number
  roundId: string
  roundIndex: number
  phase: Phase
  hash: string
  serverSeed: string | null
  openPrice: number
  price: number
  closePrice: number | null
  outcome: Outcome | null
  ticks: number[]
  pricePath: number[] | null
  phaseEndsAt: number
  bettingMs: number
  lockedMs: number
  settleMs: number
  tickMs: number
  steps: number
  winMultiplier: number
  players: PredictionPlayer[]
  pool: { up: string; down: string; upCount: number; downCount: number }
  history: PredictionHistoryEntry[]
}

interface PredictionState {
  assets: AssetState[]
  durations: Array<5 | 10 | 40>
}

const DURATION_OPTIONS: Array<5 | 10 | 40> = [5, 10, 40]

interface BetResponse {
  potentialPayout: string
  currency: string
  balance: string
  error?: string
}

interface AssetTab {
  asset: string
  name: string
}

const PLACEHOLDER_ASSETS: AssetTab[] = [
  { asset: 'BTC', name: 'Bitcoin' },
  { asset: 'ETH', name: 'Ethereum' },
  { asset: 'SOL', name: 'Solana' },
]

const CHIP_BTN =
  'h-9 shrink-0 rounded-md bg-[#243248] px-2.5 text-xs font-semibold text-muted transition-colors ' +
  'hover:bg-[#2d3d57] hover:text-ink disabled:opacity-40 ' +
  'focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-brand'

export function PredictionPanel() {
  const currency = useSession((s) => s.currency)
  const balances = useSession((s) => s.balances)
  const user = useSession((s) => s.user)
  const openAuth = useSession((s) => s.openAuth)
  const setBalance = useSession((s) => s.setBalance)
  const username = user?.username

  const [state, setState] = useState<PredictionState | null>(null)
  const [selected, setSelected] = useState('BTC')
  const [durationSec, setDurationSec] = useState<5 | 10 | 40>(40)
  const [stake, setStake] = useState('1')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(0)
  const [assetMenu, setAssetMenu] = useState(false)

  useEffect(() => {
    const source = new EventSource('/api/predictions')
    source.addEventListener('state', (e) => {
      setState(JSON.parse((e as MessageEvent).data) as PredictionState)
    })
    return () => source.close()
  }, [])

  useEffect(() => {
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(id)
  }, [])

  const active = useMemo(
    () =>
      state?.assets.find((a) => a.asset === selected && a.durationSec === durationSec) ??
      state?.assets.find((a) => a.asset === selected) ??
      state?.assets[0] ??
      null,
    [state, selected, durationSec],
  )

  const me = useMemo(
    () => active?.players.find((p) => p.username === username) ?? null,
    [active, username],
  )

  const config = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0]
  const multiplier = active?.winMultiplier ?? 1.98
  const payoutPct = Math.round(multiplier * 100)
  const stakeValue = Number(stake) || 0
  const overBalance = !!user && stakeValue > Number(balances[currency] ?? 0)
  const potential = (stakeValue * multiplier).toFixed(config.displayDecimals)

  const remainingMs = active && now > 0 ? Math.max(0, active.phaseEndsAt - now) : null
  const phaseMs = active
    ? active.phase === 'betting'
      ? active.bettingMs
      : active.phase === 'locked'
        ? active.lockedMs
        : active.settleMs
    : 20_000
  const progress =
    remainingMs === null ? 0 : Math.min(1, Math.max(0, 1 - remainingMs / phaseMs))
  const canBet = !!user && !!active && active.phase === 'betting' && !me && !busy && !overBalance

  const upPlayers = active?.players.filter((p) => p.direction === 'up') ?? []
  const downPlayers = active?.players.filter((p) => p.direction === 'down') ?? []

  async function placeBet(direction: Direction) {
    if (!user) {
      openAuth('login')
      return
    }
    if (!active || !canBet) return
    setBusy(true)
    try {
      const res = await fetch('/api/predictions/bet', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          asset: active.asset,
          durationSec: active.durationSec,
          currency,
          stake,
          direction,
        }),
      })
      const data = (await res.json()) as BetResponse
      if (!res.ok) throw new Error(data.error ?? 'Bet failed')
      setBalance(data.currency, data.balance)
      toast.success(
        `${direction === 'up' ? 'UP' : 'DOWN'} · ${active.durationSec}s ${active.asset} — pays ${data.potentialPayout} ${data.currency} if you call it right`,
      )
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function adjustStake(fn: (n: number) => number) {
    const next = Math.max(0, fn(Number(stake) || 0))
    setStake(trimAmount(next, config.displayDecimals))
  }

  const tabs: AssetTab[] = useMemo(() => {
    if (!state?.assets.length) return PLACEHOLDER_ASSETS
    const seen = new Set<string>()
    const out: AssetTab[] = []
    for (const row of state.assets) {
      if (seen.has(row.asset)) continue
      seen.add(row.asset)
      out.push({ asset: row.asset, name: row.name })
    }
    return out
  }, [state])
  const durationOptions = state?.durations?.length ? state.durations : DURATION_OPTIONS
  const seconds = remainingMs === null ? null : remainingMs / 1000

  const investUp = me?.direction === 'up' ? me.stake : me ? '0' : stakeValue > 0 ? stake : '0'
  const investDown = me?.direction === 'down' ? me.stake : me ? '0' : stakeValue > 0 ? stake : '0'
  const returnUp = me?.direction === 'up' ? me.payout : me ? '0' : potential
  const returnDown = me?.direction === 'down' ? me.payout : me ? '0' : potential

  return (
    <div className="panel overflow-hidden bg-[#0a1628]">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_21.5rem]">
        {/* Chart column ---------------------------------------------------- */}
        <div className="flex min-w-0 flex-col border-b border-white/8 lg:border-r lg:border-b-0">
          <BoardChrome
            tabs={tabs}
            active={active}
            selected={selected}
            durationSec={durationSec}
            durationOptions={durationOptions}
            assetMenu={assetMenu}
            onToggleMenu={() => setAssetMenu((v) => !v)}
            onSelect={(asset) => {
              setSelected(asset)
              setAssetMenu(false)
            }}
            onDurationChange={setDurationSec}
            investUp={investUp}
            investDown={investDown}
            returnUp={returnUp}
            returnDown={returnDown}
            currency={currency}
            payoutPct={payoutPct}
            seconds={seconds}
            progress={progress}
            phase={active?.phase ?? null}
          />

          <div className="relative min-h-[20rem] flex-1 sm:min-h-[24rem]">
            {active == null ? (
              <div className="grid h-full min-h-[20rem] place-items-center text-sm text-white/40">
                Connecting to the round…
              </div>
            ) : (
              <PriceChart
                openPrice={active.openPrice}
                ticks={active.ticks}
                price={active.price}
                steps={active.steps}
                phase={active.phase}
                symbol={active.asset}
                roundId={active.roundId}
                phaseEndsAt={active.phaseEndsAt}
                bettingMs={active.bettingMs}
                lockedMs={active.lockedMs}
                className="absolute inset-0 min-h-0"
              />
            )}

            {active?.phase === 'settled' && active.closePrice !== null && (
              <SettleOverlay active={active} position={me} />
            )}
          </div>

          <BoardFooter active={active} />
        </div>

        {/* Trade rail ------------------------------------------------------- */}
        <aside className="flex flex-col bg-[#0c1a30]">
          <header className="flex items-center justify-between border-b border-white/8 px-4 py-3">
            <div>
              <h2 className="text-sm font-bold tracking-wide text-ink">Trade</h2>
              <p className="text-[11px] text-faint">Up VS Down</p>
            </div>
            <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-bold tracking-wide text-muted uppercase">
              {active ? `#${active.roundIndex}` : '—'}
            </span>
          </header>

          <div className="grid grid-cols-2 gap-2 border-b border-white/8 px-3 py-3">
            <TraderColumn
              label="Up"
              tone="up"
              players={upPlayers}
              pool={active?.pool.up ?? '0'}
              count={active?.pool.upCount ?? 0}
            />
            <TraderColumn
              label="Down"
              tone="down"
              players={downPlayers}
              pool={active?.pool.down ?? '0'}
              count={active?.pool.downCount ?? 0}
            />
          </div>

          <div className="flex flex-1 flex-col gap-3 p-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted">
                <span>Amount ({currency})</span>
                <span className="tabular text-faint">
                  Available {user ? (balances[currency] ?? '0') : '—'}
                </span>
              </div>
              <div
                className={cn(
                  'flex items-center gap-1 rounded-lg border bg-[#081221] pr-1 pl-3 transition-colors focus-within:border-[#f6c945]/55',
                  overBalance ? 'border-danger/60' : 'border-white/10',
                )}
              >
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={stake}
                  onChange={(e) => setStake(e.target.value)}
                  disabled={!!me || (user != null && active?.phase !== 'betting')}
                  className="tabular no-spin h-11 w-full min-w-0 bg-transparent text-sm outline-none disabled:opacity-60"
                />
                <span className="shrink-0 pr-0.5 font-bold" style={{ color: config.color }}>
                  {config.symbol}
                </span>
                <button
                  type="button"
                  disabled={!!me}
                  onClick={() => adjustStake((n) => n / 2)}
                  className={CHIP_BTN}
                >
                  1/2
                </button>
                <button
                  type="button"
                  disabled={!!me}
                  onClick={() => adjustStake((n) => n * 2)}
                  className={CHIP_BTN}
                >
                  2x
                </button>
              </div>
              {user && overBalance && (
                <p className="mt-1 text-xs text-danger">Not enough {currency}</p>
              )}
            </div>

            <div className="flex flex-col gap-2.5">
              <TradeButton
                direction="up"
                payoutPct={payoutPct}
                disabled={user ? !canBet && me?.direction !== 'up' : false}
                loading={busy}
                held={me?.direction === 'up'}
                locked={!!me && me.direction !== 'up'}
                onClick={() => void placeBet('up')}
              />
              <TradeButton
                direction="down"
                payoutPct={payoutPct}
                disabled={user ? !canBet && me?.direction !== 'down' : false}
                loading={busy}
                held={me?.direction === 'down'}
                locked={!!me && me.direction !== 'down'}
                onClick={() => void placeBet('down')}
              />
            </div>

            <PositionNote position={me} active={active} seconds={seconds} />
          </div>
        </aside>
      </div>
    </div>
  )
}

function trimAmount(value: number, decimals: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0'
  const fixed = value.toFixed(decimals)
  return fixed.replace(/\.?0+$/, '') || '0'
}

const ASSET_ICONS: Record<string, string> = {
  BTC: '/img/icon/bitcoin-icon.png',
  ETH: '/img/icon/eth-icon.png',
  SOL: '/img/icon/sol-icon.png',
}

function AssetIcon({ asset, className }: { asset: string; className?: string }) {
  const src = ASSET_ICONS[asset]
  if (!src) {
    return (
      <span
        className={cn(
          'grid shrink-0 place-items-center rounded-full bg-white/10 text-[10px] font-black text-ink',
          className,
        )}
        aria-hidden
      >
        {asset.slice(0, 1)}
      </span>
    )
  }
  return (
    <img
      src={src}
      alt=""
      aria-hidden
      className={cn('shrink-0 rounded-full object-cover', className)}
    />
  )
}

function BoardChrome({
  tabs,
  active,
  selected,
  durationSec,
  durationOptions,
  assetMenu,
  onToggleMenu,
  onSelect,
  onDurationChange,
  investUp,
  investDown,
  returnUp,
  returnDown,
  currency,
  payoutPct,
  seconds,
  progress,
  phase,
}: {
  tabs: AssetTab[]
  active: AssetState | null
  selected: string
  durationSec: 5 | 10 | 40
  durationOptions: Array<5 | 10 | 40>
  assetMenu: boolean
  onToggleMenu: () => void
  onSelect: (asset: string) => void
  onDurationChange: (sec: 5 | 10 | 40) => void
  investUp: string
  investDown: string
  returnUp: string
  returnDown: string
  currency: string
  payoutPct: number
  seconds: number | null
  progress: number
  phase: Phase | null
}) {
  const asset = active?.asset ?? selected

  return (
    <div className="relative z-20 border-b border-white/8 bg-[#0a1628]/95 px-3 pt-3 pb-2 backdrop-blur-sm sm:px-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={onToggleMenu}
            className="flex items-center gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 text-sm font-semibold text-ink hover:bg-white/8"
          >
            <AssetIcon asset={asset} className="size-6" />
            {asset}/USD
            <ChevronDown className="size-3.5 text-faint" aria-hidden />
          </button>
          {assetMenu && (
            <div className="absolute top-full left-0 z-30 mt-1 min-w-[10rem] overflow-hidden rounded-lg border border-white/10 bg-[#0c1a30] shadow-xl">
              {tabs.map((tab) => (
                <button
                  key={tab.asset}
                  type="button"
                  onClick={() => onSelect(tab.asset)}
                  className={cn(
                    'flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-white/5',
                    tab.asset === asset ? 'text-[#f6c945]' : 'text-ink',
                  )}
                >
                  <AssetIcon asset={tab.asset} className="size-5" />
                  <span className="min-w-0 flex-1 font-semibold">{tab.asset}/USD</span>
                  <span className="text-[10px] text-faint">{tab.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-white/5 p-0.5">
          {durationOptions.map((sec) => {
            const activeChip = sec === durationSec
            return (
              <button
                key={sec}
                type="button"
                onClick={() => onDurationChange(sec)}
                className={cn(
                  'rounded-md px-2.5 py-1.5 text-[11px] font-black tracking-wide transition-colors',
                  activeChip
                    ? 'bg-[#f6c945] text-black'
                    : 'text-muted hover:bg-white/5 hover:text-ink',
                )}
              >
                {sec}s
              </button>
            )
          })}
        </div>

      </div>

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4">
        <InvestBlock
          side="up"
          investment={investUp}
          potential={returnUp}
          currency={currency}
          payoutPct={payoutPct}
        />

        <CircularTimer seconds={seconds} progress={progress} phase={phase} />

        <InvestBlock
          side="down"
          investment={investDown}
          potential={returnDown}
          currency={currency}
          payoutPct={payoutPct}
        />
      </div>
    </div>
  )
}

function formatMoney(amount: string, currency: string): string {
  const n = Number(amount)
  const value = Number.isFinite(n) ? n : 0
  if (currency === 'USDT' || currency === 'USDC' || currency === 'USD' || currency === 'DAI') {
    return `$${value.toFixed(2)}`
  }
  return `${trimAmount(value, 4)} ${currency}`
}

function InvestBlock({
  side,
  investment,
  potential,
  currency,
  payoutPct,
}: {
  side: Direction
  investment: string
  potential: string
  currency: string
  payoutPct: number
}) {
  const up = side === 'up'
  const tone = up ? 'text-[#3bc171]' : 'text-[#f04a4c]'
  const badge = up
    ? 'bg-[#3bc171]/18 text-[#3bc171]'
    : 'bg-[#f04a4c]/18 text-[#f04a4c]'
  const investLabel = formatMoney(investment, currency)
  const returnLabel = formatMoney(potential, currency)

  const stats = (
    <div className={cn('min-w-0', up ? 'text-left' : 'text-right')}>
      <p className="text-[10px] leading-none text-[#8b9bb4] sm:text-[11px]">Your investment</p>
      <p className={cn('tabular mt-0.5 text-sm leading-none font-bold sm:text-[15px]', tone)}>
        {investLabel}
      </p>
      <p className="mt-1.5 text-[10px] leading-none text-[#8b9bb4] sm:text-[11px]">Potential Return</p>
      <p className={cn('tabular mt-0.5 text-sm leading-none font-bold sm:text-[15px]', tone)}>
        {returnLabel}
      </p>
    </div>
  )

  const odds = (
    <div className={cn('shrink-0', up ? 'text-right' : 'text-left')}>
      <span
        className={cn(
          'inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide sm:text-[11px]',
          badge,
        )}
      >
        {up ? 'Up Wins' : 'Down Wins'}
      </span>
      <p
        className={cn(
          'mt-1 text-[1.75rem] leading-none font-black tabular-nums sm:text-[2.15rem]',
          tone,
        )}
      >
        {payoutPct}%
      </p>
    </div>
  )

  // Investment sits on the outer edge; Up/Down Wins % hugs the center timer.
  return (
    <div className="flex min-w-0 items-center justify-between gap-2 sm:gap-4">
      {up ? (
        <>
          {stats}
          {odds}
        </>
      ) : (
        <>
          {odds}
          {stats}
        </>
      )}
    </div>
  )
}

function CircularTimer({
  seconds,
  progress,
  phase,
}: {
  seconds: number | null
  progress: number
  phase: Phase | null
}) {
  const size = 76
  const stroke = 6
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const offset = c * (1 - Math.min(1, Math.max(0, progress)))
  // BC Trade keeps the ring warm orange through the live countdown.
  const tone = phase === 'settled' || phase == null ? '#5b6b7c' : '#ff9f1a'

  return (
    <div className="relative grid size-[4.75rem] place-items-center">
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tone}
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-[stroke-dashoffset] duration-100 ease-linear"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="tabular text-[1.35rem] leading-none font-black text-white">
          {seconds === null ? '—' : Math.ceil(seconds)}
        </span>
        <span className="mt-0.5 text-[10px] font-medium tracking-wide text-[#9aa8bc]">
          {phase === 'settled' ? 'Next' : 'Sec'}
        </span>
      </div>
    </div>
  )
}

function TradeButton({
  direction,
  payoutPct,
  disabled,
  loading,
  held,
  locked,
  onClick,
}: {
  direction: Direction
  payoutPct: number
  disabled: boolean
  loading: boolean
  held: boolean
  locked: boolean
  onClick: () => void
}) {
  const up = direction === 'up'
  const dead = (disabled || locked) && !held

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={dead || loading}
      className={cn(
        'relative flex h-[3.35rem] items-center justify-between gap-3 rounded-xl px-4 text-left transition-[filter,transform,opacity]',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6c945]',
        up
          ? 'bg-[#24e07a] text-black shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]'
          : 'bg-[#e85d5d] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]',
        held && 'ring-2 ring-white/80 ring-offset-2 ring-offset-[#0c1a30]',
        dead ? 'cursor-not-allowed opacity-45' : 'hover:brightness-110 active:scale-[0.99]',
      )}
    >
      <span className="flex items-center gap-2.5">
        <span
          className={cn(
            'grid size-8 place-items-center rounded-lg',
            up ? 'bg-black/10' : 'bg-black/15',
          )}
          aria-hidden
        >
          {up ? <TrendUpIcon /> : <TrendDownIcon />}
        </span>
        <span className="text-base font-black tracking-wide uppercase">
          {held ? (up ? 'Your Up' : 'Your Down') : up ? 'Up' : 'Down'}
        </span>
      </span>
      <span className={cn('tabular text-sm font-bold', up ? 'text-black/70' : 'text-white/80')}>
        {payoutPct}%
      </span>
      {loading && (
        <span
          aria-hidden
          className="absolute right-3 size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
    </button>
  )
}

function TrendUpIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden>
      <path
        d="M4 16.5 10 10l3.5 3.5L20 7"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14.5 7H20v5.5"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function TrendDownIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden>
      <path
        d="M4 7.5 10 14l3.5-3.5L20 17"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14.5 17H20v-5.5"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function TraderColumn({
  label,
  tone,
  players,
  pool,
  count,
}: {
  label: string
  tone: Direction
  players: PredictionPlayer[]
  pool: string
  count: number
}) {
  const up = tone === 'up'
  const shown = players.slice(0, 4)

  return (
    <div
      className={cn(
        'rounded-lg border px-2 py-2',
        up ? 'border-[#24e07a]/25 bg-[#24e07a]/5' : 'border-[#e85d5d]/25 bg-[#e85d5d]/5',
      )}
    >
      <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold tracking-wide uppercase">
        <span className={up ? 'text-[#24e07a]' : 'text-[#ff6b6b]'}>{label}</span>
        <span className="tabular text-faint">{count}</span>
      </div>
      <div className="min-h-[4.5rem] space-y-1">
        {shown.length === 0 ? (
          <p className="py-3 text-center text-[10px] text-faint">No bets</p>
        ) : (
          shown.map((p) => (
            <div key={`${p.username}-${p.direction}`} className="flex items-center gap-1.5">
              <span
                className={cn(
                  'grid size-5 shrink-0 place-items-center rounded-full text-[9px] font-black',
                  up ? 'bg-[#24e07a]/25 text-[#24e07a]' : 'bg-[#e85d5d]/25 text-[#ff8a8a]',
                )}
              >
                {p.username.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 truncate text-[10px] text-muted">{p.username}</span>
              <span className="tabular text-[10px] font-semibold text-ink">{p.stake}</span>
            </div>
          ))
        )}
      </div>
      <p
        className={cn(
          'tabular mt-1 text-[10px] font-semibold',
          up ? 'text-[#24e07a]' : 'text-[#ff6b6b]',
        )}
      >
        {pool}
      </p>
    </div>
  )
}

function PositionNote({
  position,
  active,
  seconds,
}: {
  position: PredictionPlayer | null
  active: AssetState | null
  seconds: number | null
}) {
  if (!position || !active) {
    return (
      <p className="text-center text-[11px] text-faint">
        Flat closes are ties — stake refunded in full.
      </p>
    )
  }

  const up = position.direction === 'up'
  const result = position.result

  return (
    <div
      className={cn(
        'rounded-lg border px-3 py-2 text-xs',
        result === 'won'
          ? 'border-[#24e07a]/45 bg-[#24e07a]/10'
          : result === 'lost'
            ? 'border-[#e85d5d]/45 bg-[#e85d5d]/10'
            : result === 'push'
              ? 'border-[#f6c945]/45 bg-[#f6c945]/10'
              : 'border-white/10 bg-white/5',
      )}
    >
      <p className="font-medium text-muted">
        Your call{' '}
        <span className={cn('font-bold', up ? 'text-[#24e07a]' : 'text-[#ff6b6b]')}>
          {up ? '▲ UP' : '▼ DOWN'}
        </span>
      </p>
      <p
        className={cn(
          'mt-0.5 font-semibold',
          result === 'won'
            ? 'text-[#24e07a]'
            : result === 'lost'
              ? 'text-[#ff6b6b]'
              : result === 'push'
                ? 'text-[#f6c945]'
                : 'text-muted',
        )}
      >
        {result === null &&
          (active.phase === 'locked'
            ? seconds === null
              ? 'Running…'
              : `Settles in ${seconds.toFixed(1)}s`
            : 'Locked in')}
        {result === 'won' && `Won ${position.payout} ${position.currency}`}
        {result === 'lost' && 'Lost this round'}
        {result === 'push' && 'Tie — stake refunded'}
      </p>
    </div>
  )
}

function SettleOverlay({
  active,
  position,
}: {
  active: AssetState
  position: PredictionPlayer | null
}) {
  const outcome = active.outcome
  const close = active.closePrice ?? active.price

  return (
    <div className="animate-rise absolute inset-x-4 bottom-4 z-20 rounded-xl border border-white/15 bg-[#0a1628]/92 px-4 py-3 shadow-2xl backdrop-blur-md sm:inset-x-auto sm:right-4 sm:left-auto sm:min-w-[16rem]">
      <p
        className={cn(
          'text-sm font-bold',
          outcome === 'up'
            ? 'text-[#24e07a]'
            : outcome === 'down'
              ? 'text-[#ff6b6b]'
              : 'text-[#f6c945]',
        )}
      >
        {outcome === 'up' && 'Closed UP'}
        {outcome === 'down' && 'Closed DOWN'}
        {outcome === 'flat' && 'Flat close — tie'}
      </p>
      <p className="tabular mt-0.5 text-xs text-muted">
        {formatPrice(active.openPrice)} → {formatPrice(close)} (
        {formatMove(close, active.openPrice)})
      </p>
      <p className="mt-1 text-xs text-faint">
        {outcome === 'flat'
          ? 'Every stake was refunded.'
          : position == null
            ? 'You sat this round out.'
            : position.result === 'won'
              ? `You called it — ${position.payout} ${position.currency}.`
              : position.result === 'push'
                ? 'Tie — stake refunded.'
                : 'Wrong call this round.'}
      </p>
    </div>
  )
}

function BoardFooter({ active }: { active: AssetState | null }) {
  const history = active?.history.slice(0, 12) ?? []

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/8 px-3 py-2.5 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-faint">
        <span>
          Round{' '}
          <span className="tabular text-muted">{active ? `#${active.roundIndex}` : '—'}</span>
        </span>
        <span>
          Pays <span className="tabular text-[#24e07a]">1.98×</span>
        </span>
        <span className="hidden sm:inline">Live Binance spot · USDT</span>
      </div>
      <div className="flex items-center gap-1.5">
        {history.length === 0 ? (
          <span className="text-[10px] text-faint">No history yet</span>
        ) : (
          history
            .slice()
            .reverse()
            .map((round) => (
              <span
                key={round.roundIndex}
                title={`#${round.roundIndex} ${formatMove(round.closePrice, round.openPrice)}`}
                className={cn(
                  'size-2.5 rounded-full',
                  round.outcome === 'up'
                    ? 'bg-[#24e07a]'
                    : round.outcome === 'down'
                      ? 'bg-[#e85d5d]'
                      : 'bg-[#f6c945]',
                )}
              />
            ))
        )}
      </div>
    </div>
  )
}
