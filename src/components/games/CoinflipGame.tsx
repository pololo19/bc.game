'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Coins, Info, Trophy } from 'lucide-react'
import { useSession } from '@/store/session'
import { formatUsdAmount, getCurrency, toMinor, toNumber, toUsdMinor, usdToStake } from '@/lib/currencies'
import type { CoinSide } from '@/lib/games/coinflip'
import { formatMultiplier, cn } from '@/lib/utils'

interface CoinflipStep {
  pick: CoinSide
  result: CoinSide
  won: boolean
}

interface CoinflipView {
  id: string
  currency: string
  wager: string
  streak: number
  status: 'active' | 'busted' | 'cashed'
  multiplier: number
  nextMultiplier: number | null
  payout: string
  nextPayout: string | null
  history: CoinflipStep[]
}

const QUICK_AMOUNTS = ['0.10', '1.00', '10.00', '100.00']

export function CoinflipGame() {
  const { user, currency, balances, setBalance, openAuth } = useSession()
  const [wager, setWager] = useState('1.00')
  const [game, setGame] = useState<CoinflipView | null>(null)
  const [busy, setBusy] = useState(false)
  const [flipping, setFlipping] = useState(false)
  const [rotation, setRotation] = useState(0)
  const [coinFace, setCoinFace] = useState<CoinSide>('heads')
  const [banner, setBanner] = useState<{ tone: 'win' | 'loss' | 'cash'; text: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const flipTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const balanceUsd = toNumber(toUsdMinor(toMinor(balances[currency] ?? '0'), currency))
  const isActive = game?.status === 'active'
  const currentStreak = game?.streak ?? 0
  const displayMultiplier = isActive && currentStreak > 0 ? game.multiplier : 0

  const loadActive = useCallback(async () => {
    try {
      const res = await fetch('/api/coinflip/active', { cache: 'no-store' })
      if (!res.ok) return
      const data = (await res.json()) as { game: CoinflipView | null }
      if (data.game) {
        setGame(data.game)
        setWager(data.game.wager)
        const last = data.game.history[data.game.history.length - 1]
        if (last) {
          setCoinFace(last.result)
          setRotation(last.result === 'heads' ? 0 : 180)
        }
      }
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    if (user) void loadActive()
    return () => {
      if (flipTimer.current) clearTimeout(flipTimer.current)
    }
  }, [user, loadActive])

  function adjustWager(factor: number) {
    if (isActive) return
    const current = Number(wager) || 0
    const next = Math.max(0.01, Math.min(balanceUsd || 1000, current * factor))
    setWager(next.toFixed(2))
  }

  async function startRound(): Promise<CoinflipView | null> {
    if (!user) {
      openAuth('login')
      return null
    }
    setError(null)
    setBanner(null)
    const res = await fetch('/api/coinflip/start', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ currency, wager: usdToStake(wager, currency) }),
    })
    const data = (await res.json()) as { game?: CoinflipView; balance?: string; error?: string }
    if (!res.ok || !data.game) {
      setError(data.error ?? 'Could not start round')
      return null
    }
    if (data.balance !== undefined) setBalance(currency, data.balance)
    setGame(data.game)
    return data.game
  }

  async function handleStartClick() {
    if (busy || flipping) return
    setBusy(true)
    try {
      await startRound()
    } finally {
      setBusy(false)
    }
  }

  async function handleFlip(side: CoinSide) {
    if (busy || flipping) return
    if (!user) {
      openAuth('login')
      return
    }

    setBusy(true)
    setError(null)
    setBanner(null)

    try {
      if (!isActive) {
        const started = await startRound()
        if (!started) return
      }

      const res = await fetch('/api/coinflip/flip', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ side }),
      })
      const data = (await res.json()) as { game?: CoinflipView; balance?: string; error?: string }
      if (!res.ok || !data.game) {
        setError(data.error ?? 'Flip failed')
        return
      }

      const updated = data.game
      const last = updated.history[updated.history.length - 1]
      const targetFace: CoinSide = last?.result ?? 'heads'

      setFlipping(true)
      setRotation((prev) => {
        const base = prev - (prev % 360)
        return base + 1080 + (targetFace === 'heads' ? 0 : 180)
      })

      flipTimer.current = setTimeout(() => {
        setCoinFace(targetFace)
        setGame(updated)
        if (data.balance !== undefined) setBalance(updated.currency, data.balance)
        setFlipping(false)

        if (updated.status === 'busted') {
          setBanner({
            tone: 'loss',
            text: `Landed on ${targetFace.toUpperCase()} — Series ended`,
          })
        } else if (updated.status === 'cashed') {
          setBanner({
            tone: 'cash',
            text: `Max series! Won ${updated.payout} ${updated.currency}`,
          })
        } else {
          setBanner({
            tone: 'win',
            text: `${targetFace.toUpperCase()}! ${formatMultiplier(updated.multiplier)} — Flip again or Cash Out`,
          })
        }
      }, 650)
    } finally {
      setBusy(false)
    }
  }

  async function handleCashout() {
    if (busy || flipping || !isActive || currentStreak < 1) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/coinflip/cashout', { method: 'POST' })
      const data = (await res.json()) as { game?: CoinflipView; balance?: string; error?: string }
      if (!res.ok || !data.game) {
        setError(data.error ?? 'Cashout failed')
        return
      }
      if (data.balance !== undefined) setBalance(data.game.currency, data.balance)
      setGame(data.game)
      setBanner({
        tone: 'cash',
        text: `Cashed out ${formatUsdAmount(Number(data.game.payout) * getCurrency(data.game.currency).usdRate)} (${formatMultiplier(data.game.multiplier)})`,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-white/10 bg-[#0C2442] shadow-[0_14px_40px_rgba(0,0,0,0.35)] lg:grid-cols-[320px_1fr]">
      {/* Left control panel (BC.Game layout in Bonenza colors) */}
      <aside className="flex flex-col gap-3.5 border-b border-white/10 bg-[#0C2442] p-4 lg:border-b-0 lg:border-r">
        {/* Amount input + 1/2, 2x inline */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[#98A7B5]">
            <span className="font-semibold">Amount</span>
            <span className="tabular font-mono text-brand">{formatUsdAmount(balanceUsd)}</span>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#081629] p-1.5 focus-within:border-brand/60">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand/15 text-xs font-black text-brand">
              $
            </span>
            <input
              type="number"
              min="0.01"
              step="0.1"
              value={wager}
              disabled={isActive}
              onChange={(e) => setWager(e.target.value)}
              className="tabular min-w-0 flex-1 bg-transparent px-1.5 text-sm font-bold text-white outline-none disabled:opacity-60"
            />
            <button
              type="button"
              disabled={isActive}
              onClick={() => adjustWager(0.5)}
              className="h-7 rounded-lg bg-[#122b4a] px-2.5 text-xs font-bold text-[#98A7B5] transition-colors hover:bg-[#1a3b63] hover:text-white disabled:opacity-40"
            >
              1/2
            </button>
            <button
              type="button"
              disabled={isActive}
              onClick={() => adjustWager(2)}
              className="h-7 rounded-lg bg-[#122b4a] px-2.5 text-xs font-bold text-[#98A7B5] transition-colors hover:bg-[#1a3b63] hover:text-white disabled:opacity-40"
            >
              2×
            </button>
          </div>

          {/* 4 quick preset buttons */}
          <div className="grid grid-cols-4 gap-1.5">
            {QUICK_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                disabled={isActive}
                onClick={() => setWager(amt)}
                className="tabular h-8 rounded-lg border border-white/5 bg-[#081629] text-xs font-bold text-[#98A7B5] transition-colors hover:border-[#00bae6]/40 hover:text-white disabled:opacity-40"
              >
                {Number(amt)}
              </button>
            ))}
          </div>
        </div>

        {/* Bet Heads / Bet Tails */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy || flipping}
            onClick={() => void handleFlip('heads')}
            className={cn(
              'flex h-11 items-center justify-center gap-2 rounded-xl border border-amber-400/25 bg-[#081629] px-3 text-xs font-bold text-white transition-all hover:border-amber-400/60 hover:bg-amber-500/10 active:scale-[0.98] disabled:opacity-50',
              isActive && 'ring-1 ring-amber-400/30',
            )}
          >
            <span className="flex size-5 items-center justify-center rounded-full bg-gradient-to-b from-[#FEF08A] via-[#F59E0B] to-[#B45309] text-[10px] font-black text-[#451A03] shadow-sm">
              H
            </span>
            Bet Heads
          </button>

          <button
            type="button"
            disabled={busy || flipping}
            onClick={() => void handleFlip('tails')}
            className={cn(
              'flex h-11 items-center justify-center gap-2 rounded-xl border border-[#00bae6]/25 bg-[#081629] px-3 text-xs font-bold text-white transition-all hover:border-[#0dfde4]/60 hover:bg-[#00bae6]/10 active:scale-[0.98] disabled:opacity-50',
              isActive && 'ring-1 ring-[#0dfde4]/30',
            )}
          >
            <span className="flex size-5 items-center justify-center rounded-full bg-gradient-to-b from-[#E0F2FE] via-[#7DD3FC] to-[#0284C7] text-[10px] font-black text-[#082F49] shadow-sm">
              T
            </span>
            Bet Tails
          </button>
        </div>

        {/* Primary Bet / Cash Out button */}
        {isActive && currentStreak >= 1 ? (
          <button
            type="button"
            disabled={busy || flipping}
            onClick={() => void handleCashout()}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#10B981] via-[#0DFDE4] to-[#00BAE6] text-sm font-black text-[#041926] shadow-[0_0_24px_rgba(13,253,228,0.35)] transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
          >
            <Trophy className="size-4" aria-hidden />
            Cash Out {game.payout} {game.currency}
          </button>
        ) : (
          <button
            type="button"
            disabled={busy || flipping || isActive}
            onClick={() => void handleStartClick()}
            className="bz-play flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-black tracking-wide disabled:opacity-60"
          >
            <Coins className="size-4" aria-hidden />
            {isActive ? 'Pick Heads or Tails' : 'Bet'}
          </button>
        )}

        {/* Info strip */}
        <div className="flex items-center justify-center gap-1.5 rounded-xl border border-[#00bae6]/20 bg-[#081629]/80 px-3 py-2 text-[11px] font-medium text-[#7ce6ff]">
          <Info className="size-3.5 shrink-0 text-[#0dfde4]" aria-hidden />
          {isActive && game.nextPayout ? (
            <span className="tabular">
              Next win: <strong className="text-white">{game.nextPayout} {game.currency}</strong> ({formatMultiplier(game.nextMultiplier ?? 1)})
            </span>
          ) : (
            <span>Pick Heads or Tails to build your winning series.</span>
          )}
        </div>

        {error && (
          <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300">
            {error}
          </p>
        )}
      </aside>

      {/* Right Stage (BC.Game scenic arena in Bonenza Ocean style) */}
      <section className="relative flex min-h-[440px] flex-col items-center justify-between overflow-hidden bg-gradient-to-b from-[#061121] via-[#091c34] to-[#0b2340] p-4 sm:p-6">
        {/* Scenic night sky + moon + ocean-navy cliff silhouettes */}
        <svg
          viewBox="0 0 900 460"
          preserveAspectRatio="xMidYMax slice"
          className="pointer-events-none absolute inset-0 size-full"
          aria-hidden
        >
          {/* Stars */}
          <g fill="#7ce6ff" fillOpacity="0.45">
            <circle cx="110" cy="70" r="1.5" />
            <circle cx="240" cy="48" r="1.2" />
            <circle cx="380" cy="65" r="1.6" />
            <circle cx="520" cy="42" r="1.3" />
            <circle cx="660" cy="75" r="1.5" />
            <circle cx="790" cy="55" r="1.2" />
            <circle cx="310" cy="110" r="1.1" />
            <circle cx="590" cy="105" r="1.1" />
          </g>
          {/* Glowing Moon */}
          <circle cx="135" cy="98" r="30" fill="#bae6fd" fillOpacity="0.18" />
          <circle cx="135" cy="98" r="22" fill="#e0f2fe" fillOpacity="0.85" />
          <circle cx="128" cy="92" r="4" fill="#94a3b8" fillOpacity="0.35" />
          <circle cx="143" cy="104" r="5" fill="#94a3b8" fillOpacity="0.3" />
          <circle cx="138" cy="87" r="2.5" fill="#94a3b8" fillOpacity="0.3" />

          {/* Back mountain cliffs */}
          <path
            d="M0 340 L65 210 L130 255 L205 170 L280 285 L340 245 L430 330 L540 270 L620 295 L710 185 L790 230 L855 150 L900 220 L900 460 L0 460 Z"
            fill="#07182d"
          />
          {/* Mid cliffs */}
          <path
            d="M0 370 L95 270 L175 315 L250 250 L330 355 L580 355 L675 265 L750 310 L835 235 L900 295 L900 460 L0 460 Z"
            fill="#0a203b"
          />
          {/* Arena floor */}
          <rect x="0" y="360" width="900" height="100" fill="#08192e" />
        </svg>

        {/* Ambient glow behind coin */}
        <div
          className={cn(
            'pointer-events-none absolute left-1/2 top-1/2 size-72 -translate-x-1/2 -translate-y-1/2 rounded-full blur-[85px] transition-colors duration-500',
            banner?.tone === 'loss'
              ? 'bg-rose-500/25'
              : banner?.tone === 'win' || banner?.tone === 'cash'
                ? 'bg-[#0DFDE4]/25'
                : coinFace === 'heads'
                  ? 'bg-amber-400/20'
                  : 'bg-[#00BAE6]/25',
          )}
        />

        {/* Top Result Bar (matches BC.Game "Game result will be displayed") */}
        <div className="relative z-10 flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#0C2442]/80 px-4 py-2 backdrop-blur-sm">
          {banner ? (
            <span
              className={cn(
                'text-xs font-bold sm:text-sm',
                banner.tone === 'loss' ? 'text-rose-300' : 'text-[#0dfde4]',
              )}
            >
              {banner.text}
            </span>
          ) : game && game.history.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {game.history.map((step, i) => (
                <span
                  key={i}
                  className={cn(
                    'flex size-6 items-center justify-center rounded-full text-[10px] font-black ring-2',
                    step.result === 'heads'
                      ? 'bg-gradient-to-b from-[#FDE68A] to-[#D97706] text-[#451A03]'
                      : 'bg-gradient-to-b from-[#E0F2FE] to-[#0284C7] text-[#082F49]',
                    step.won ? 'ring-[#0dfde4]' : 'ring-rose-500',
                  )}
                >
                  {step.result === 'heads' ? 'H' : 'T'}
                </span>
              ))}
            </div>
          ) : (
            <span className="text-xs font-medium text-[#98A7B5]">
              Game result will be displayed
            </span>
          )}
        </div>

        {/* Center row: Series Card | 3D Coin on Pedestal | Multiply Card */}
        <div className="relative z-10 my-4 grid w-full max-w-[780px] grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
          {/* Left Floating Card: Series */}
          <div className="mx-auto flex h-36 w-full max-w-[132px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0C2442]/80 px-3 text-center shadow-[0_10px_28px_rgba(0,0,0,0.35)] backdrop-blur-md sm:h-44">
            <span className="tabular text-3xl font-black text-white sm:text-4xl">
              {currentStreak}
            </span>
            <span className="mt-3 text-xs font-bold tracking-wide text-[#98A7B5] sm:text-sm">
              Series
            </span>
          </div>

          {/* Center: 3D Metallic Coin + 3-tier Pedestal */}
          <div className="flex flex-col items-center">
            <div className="relative z-10" style={{ perspective: '1100px' }}>
              <div
                className="relative size-44 sm:size-52"
                style={{
                  transformStyle: 'preserve-3d',
                  transform: `rotateY(${rotation}deg)`,
                  transition: 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                {/* HEADS Face (Gold) */}
                <div
                  className="absolute inset-0 flex items-center justify-center rounded-full p-2.5 shadow-[0_0_45px_rgba(251,191,36,0.35),inset_0_2px_6px_rgba(255,255,255,0.65)]"
                  style={{
                    backfaceVisibility: 'hidden',
                    background:
                      'conic-gradient(from 45deg, #FEF08A, #F59E0B, #B45309, #FCD34D, #D97706, #FEF08A)',
                  }}
                >
                  <div className="relative flex size-full items-center justify-center rounded-full border-4 border-[#92400E]/40 bg-gradient-to-br from-[#FDE68A] via-[#F59E0B] to-[#B45309] shadow-inner">
                    <div className="flex size-[76%] flex-col items-center justify-center rounded-full border-2 border-[#FEF3C7]/75 bg-gradient-to-b from-[#FEF08A] via-[#F59E0B] to-[#D97706] shadow-[inset_0_4px_14px_rgba(120,53,15,0.4)]">
                      <span className="text-[9px] font-black tracking-[0.22em] text-[#78350F]/80 uppercase">
                        Bonenza
                      </span>
                      <span className="mt-0.5 text-2xl font-black tracking-wider text-[#451A03] sm:text-3xl">
                        HEADS
                      </span>
                      <span className="mt-0.5 text-[9px] font-bold tracking-[0.18em] text-[#78350F]/80 uppercase">
                        ★ Gold ★
                      </span>
                    </div>
                    <div className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-tr from-transparent via-white/25 to-transparent" />
                  </div>
                </div>

                {/* TAILS Face (Silver / Aqua) */}
                <div
                  className="absolute inset-0 flex items-center justify-center rounded-full p-2.5 shadow-[0_0_45px_rgba(13,253,228,0.35),inset_0_2px_6px_rgba(255,255,255,0.65)]"
                  style={{
                    backfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg)',
                    background:
                      'conic-gradient(from 45deg, #E0F2FE, #0DFDE4, #0284C7, #BAE6FD, #0369A1, #E0F2FE)',
                  }}
                >
                  <div className="relative flex size-full items-center justify-center rounded-full border-4 border-[#0C4A6E]/40 bg-gradient-to-br from-[#E0F2FE] via-[#38BDF8] to-[#0369A1] shadow-inner">
                    <div className="flex size-[76%] flex-col items-center justify-center rounded-full border-2 border-white/80 bg-gradient-to-b from-[#E0F2FE] via-[#7DD3FC] to-[#0284C7] shadow-[inset_0_4px_14px_rgba(7,89,133,0.4)]">
                      <span className="text-[9px] font-black tracking-[0.22em] text-[#0C4A6E]/80 uppercase">
                        Bonenza
                      </span>
                      <span className="mt-0.5 text-2xl font-black tracking-wider text-[#082F49] sm:text-3xl">
                        TAILS
                      </span>
                      <span className="mt-0.5 text-[9px] font-bold tracking-[0.18em] text-[#0C4A6E]/80 uppercase">
                        ★ Aqua ★
                      </span>
                    </div>
                    <div className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-tr from-transparent via-white/30 to-transparent" />
                  </div>
                </div>
              </div>
            </div>

            {/* 3D stepped circular pedestal */}
            <svg
              viewBox="0 0 320 96"
              className="-mt-4 w-64 drop-shadow-[0_14px_24px_rgba(0,0,0,0.65)] sm:w-80"
              aria-hidden
            >
              <defs>
                <linearGradient id="ped-side" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#071324" />
                  <stop offset="35%" stopColor="#132e50" />
                  <stop offset="65%" stopColor="#183a63" />
                  <stop offset="100%" stopColor="#071324" />
                </linearGradient>
                <linearGradient id="ped-top" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1c4473" />
                  <stop offset="100%" stopColor="#0d2542" />
                </linearGradient>
                <radialGradient id="coin-shadow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#000000" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#000000" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Ground shadow */}
              <ellipse cx="160" cy="76" rx="146" ry="18" fill="#020812" fillOpacity="0.7" />

              {/* Bottom tier (3) */}
              <path
                d="M28 54 L28 68 A132 18 0 0 0 292 68 L292 54 Z"
                fill="url(#ped-side)"
              />
              <ellipse
                cx="160"
                cy="54"
                rx="132"
                ry="18"
                fill="url(#ped-top)"
                stroke="#38bdf8"
                strokeOpacity="0.22"
                strokeWidth="1.2"
              />

              {/* Middle tier (2) */}
              <path
                d="M56 36 L56 50 A104 15 0 0 0 264 50 L264 36 Z"
                fill="url(#ped-side)"
              />
              <ellipse
                cx="160"
                cy="36"
                rx="104"
                ry="15"
                fill="url(#ped-top)"
                stroke="#38bdf8"
                strokeOpacity="0.3"
                strokeWidth="1.2"
              />

              {/* Top tier (1) */}
              <path
                d="M84 20 L84 33 A76 12 0 0 0 236 33 L236 20 Z"
                fill="url(#ped-side)"
              />
              <ellipse
                cx="160"
                cy="20"
                rx="76"
                ry="12"
                fill="url(#ped-top)"
                stroke="#0dfde4"
                strokeOpacity="0.45"
                strokeWidth="1.4"
              />

              {/* Coin contact shadow on top tier */}
              <ellipse cx="160" cy="20" rx="52" ry="7" fill="url(#coin-shadow)" />
            </svg>
          </div>

          {/* Right Floating Card: Multiply */}
          <div className="mx-auto flex h-36 w-full max-w-[132px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0C2442]/80 px-3 text-center shadow-[0_10px_28px_rgba(0,0,0,0.35)] backdrop-blur-md sm:h-44">
            <span className="tabular text-2xl font-black text-[#0dfde4] sm:text-3xl">
              ×{displayMultiplier.toFixed(2)}
            </span>
            <span className="mt-3 text-xs font-bold tracking-wide text-[#98A7B5] sm:text-sm">
              Multiply
            </span>
          </div>
        </div>

        {/* Bottom subtle history strip */}
        <div className="relative z-10 h-5 text-[11px] font-medium text-[#98A7B5]">
          {isActive && currentStreak > 0
            ? `Current payout: ${game.payout} ${game.currency}`
            : '99.00% RTP · Provably Fair'}
        </div>
      </section>
    </div>
  )
}
