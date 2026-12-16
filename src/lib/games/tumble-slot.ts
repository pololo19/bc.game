export interface SlotTheme {
  symbols: { id: string; label: string; color: string; tier: 'high' | 'low'; pay8: number; pay10: number; pay12: number }[]
  scatter: { id: string; label: string; color: string }
}

export const SLOT_THEMES: Record<string, SlotTheme> = {
  'gates-of-olympus': {
    symbols: [
      { id: 'crown', label: '👑', color: '#FBBF24', tier: 'high', pay8: 10, pay10: 25, pay12: 50 },
      { id: 'hourglass', label: '⏳', color: '#F59E0B', tier: 'high', pay8: 2.5, pay10: 10, pay12: 25 },
      { id: 'ring', label: '💍', color: '#F472B6', tier: 'high', pay8: 2, pay10: 5, pay12: 15 },
      { id: 'chalice', label: '🏆', color: '#A78BFA', tier: 'high', pay8: 1.5, pay10: 2, pay12: 12 },
      { id: 'ruby', label: '♦️', color: '#EF4444', tier: 'low', pay8: 1, pay10: 1.5, pay12: 10 },
      { id: 'amethyst', label: '🔮', color: '#C084FC', tier: 'low', pay8: 0.8, pay10: 1.2, pay12: 8 },
      { id: 'emerald', label: '❇️', color: '#34D399', tier: 'low', pay8: 0.5, pay10: 1, pay12: 5 },
      { id: 'sapphire', label: '💎', color: '#38BDF8', tier: 'low', pay8: 0.4, pay10: 0.9, pay12: 4 },
      { id: 'topaz', label: '⭐', color: '#FDE047', tier: 'low', pay8: 0.25, pay10: 0.75, pay12: 2 },
    ],
    scatter: { id: 'zeus', label: '⚡', color: '#0DFDE4' },
  },
  'sweet-bonanza': {
    symbols: [
      { id: 'heart', label: '❤️', color: '#F43F5E', tier: 'high', pay8: 10, pay10: 25, pay12: 50 },
      { id: 'candy-p', label: '🍬', color: '#C084FC', tier: 'high', pay8: 2.5, pay10: 10, pay12: 25 },
      { id: 'candy-g', label: '🍏', color: '#4ADE80', tier: 'high', pay8: 2, pay10: 5, pay12: 15 },
      { id: 'candy-b', label: '🫐', color: '#38BDF8', tier: 'high', pay8: 1.5, pay10: 2, pay12: 12 },
      { id: 'apple', label: '🍎', color: '#EF4444', tier: 'low', pay8: 1, pay10: 1.5, pay12: 10 },
      { id: 'plum', label: '🍑', color: '#FB923C', tier: 'low', pay8: 0.8, pay10: 1.2, pay12: 8 },
      { id: 'melon', label: '🍉', color: '#34D399', tier: 'low', pay8: 0.5, pay10: 1, pay12: 5 },
      { id: 'grape', label: '🍇', color: '#A78BFA', tier: 'low', pay8: 0.4, pay10: 0.9, pay12: 4 },
      { id: 'banana', label: '🍌', color: '#FDE047', tier: 'low', pay8: 0.25, pay10: 0.75, pay12: 2 },
    ],
    scatter: { id: 'lollipop', label: '🍭', color: '#F472B6' },
  },
}

export function getSlotTheme(slug: string): SlotTheme {
  return SLOT_THEMES[slug] ?? SLOT_THEMES['gates-of-olympus']
}

export interface GridCell {
  symbolId: string
  multiplier?: number
}

export interface TumbleStep {
  grid: GridCell[] // 30 cells (6 cols x 5 rows)
  winningIndices: number[]
  stepWinMultiplier: number
}

export interface TumbleSpinResult {
  steps: TumbleStep[]
  orbMultiplier: number
  totalMultiplier: number
}

const ORB_VALUES = [2, 2, 2, 3, 3, 5, 5, 10, 15, 25, 50, 100]

export function runTumbleSpin(slug: string, rng: () => number): TumbleSpinResult {
  const theme = getSlotTheme(slug)
  const pool = theme.symbols

  function pickCell(): GridCell {
    const r = rng()
    if (r < 0.028) {
      const orb = ORB_VALUES[Math.floor(rng() * ORB_VALUES.length)] ?? 2
      return { symbolId: 'orb', multiplier: orb }
    }
    // Weight low symbols slightly higher for realistic 96.5% RTP hit cadence
    const idx =
      rng() < 0.62
        ? 4 + Math.floor(rng() * 5) // low tier (indices 4..8)
        : Math.floor(rng() * 4) // high tier (indices 0..3)
    return { symbolId: pool[idx]?.id ?? pool[0].id }
  }

  let grid: GridCell[] = Array.from({ length: 30 }, () => pickCell())
  const steps: TumbleStep[] = []
  let baseWin = 0

  for (let cascade = 0; cascade < 8; cascade++) {
    const counts = new Map<string, number[]>()
    grid.forEach((cell, idx) => {
      if (cell.symbolId === 'orb') return
      const arr = counts.get(cell.symbolId) ?? []
      arr.push(idx)
      counts.set(cell.symbolId, arr)
    })

    const winningIndices: number[] = []
    let stepWin = 0

    for (const [symId, indices] of counts.entries()) {
      if (indices.length >= 8) {
        const def = pool.find((s) => s.id === symId)
        if (!def) continue
        const pay =
          indices.length >= 12 ? def.pay12 : indices.length >= 10 ? def.pay10 : def.pay8
        stepWin += pay
        winningIndices.push(...indices)
      }
    }

    steps.push({
      grid: grid.map((c) => ({ ...c })),
      winningIndices,
      stepWinMultiplier: Number(stepWin.toFixed(2)),
    })

    if (winningIndices.length === 0) break

    baseWin += stepWin

    // Tumble: remove winning cells and drop remaining down per column
    const winSet = new Set(winningIndices)
    const nextGrid: GridCell[] = new Array(30)
    for (let col = 0; col < 6; col++) {
      const survivors: GridCell[] = []
      for (let row = 4; row >= 0; row--) {
        const idx = row * 6 + col
        if (!winSet.has(idx)) survivors.push(grid[idx])
      }
      while (survivors.length < 5) {
        survivors.push(pickCell())
      }
      for (let row = 4; row >= 0; row--) {
        nextGrid[row * 6 + col] = survivors[4 - row]
      }
    }
    grid = nextGrid
  }

  const orbMultiplier =
    baseWin > 0
      ? grid.reduce((sum, cell) => sum + (cell.multiplier ?? 0), 0)
      : 0

  const totalMultiplier = Number(
    (baseWin * (orbMultiplier > 0 ? orbMultiplier : 1)).toFixed(2),
  )

  return {
    steps,
    orbMultiplier,
    totalMultiplier,
  }
}
