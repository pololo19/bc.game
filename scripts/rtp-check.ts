import { floats } from '../src/lib/provably-fair'
import { diceFromFloats } from '../src/lib/games/dice'
import { limboFromFloats } from '../src/lib/games/limbo'
import { plinkoFromFloats, plinkoRtp } from '../src/lib/games/plinko'
import { wheelFromFloats, wheelRtp, wheelRing } from '../src/lib/games/wheel'
import { minesFromFloats, minesMultiplier } from '../src/lib/games/mines'
import { crashPointFromHashHex } from '../src/lib/games/crash'
import { createHash, randomBytes } from 'crypto'

const N = 200_000
const server = randomBytes(32).toString('hex')
const client = 'test-client-seed'

// 1. Uniformity of the raw float stream
let sum = 0, min = 1, max = 0
const buckets = new Array(10).fill(0)
for (let n = 1; n <= N; n++) {
  const f = floats(server, client, n, 1)[0]
  sum += f; min = Math.min(min, f); max = Math.max(max, f)
  buckets[Math.min(9, Math.floor(f * 10))]++
}
console.log('float mean      ', (sum / N).toFixed(5), '(expect ~0.50000)')
console.log('float range     ', min.toFixed(6), '→', max.toFixed(6))
const chi = buckets.reduce((a, b) => a + (b - N / 10) ** 2 / (N / 10), 0)
console.log('chi-sq (9 dof)  ', chi.toFixed(2), chi < 21.67 ? 'PASS (p>0.01)' : 'FAIL')

// 2. Dice RTP at several targets
console.log('\nDice RTP by target:')
for (const target of [10, 50, 90, 98]) {
  let ret = 0
  for (let n = 1; n <= N; n++) {
    const o = diceFromFloats(floats(server, client, n, 1), { target, direction: 'over' })
    ret += o.won ? o.multiplier : 0
  }
  console.log(`  over ${String(target).padStart(2)} → ${(ret / N * 100).toFixed(2)}%`)
}

// 3. Limbo RTP at several targets
console.log('\nLimbo RTP by target:')
for (const t of [1.5, 2, 10, 100]) {
  let ret = 0
  for (let n = 1; n <= N; n++) {
    if (limboFromFloats(floats(server, client, n, 1), { targetMultiplier: t }).won) ret += t
  }
  console.log(`  ${String(t).padStart(5)}x → ${(ret / N * 100).toFixed(2)}%`)
}

// 4. Plinko / Wheel: analytic tables vs empirical
console.log('\nPlinko (analytic | empirical over 200k):')
for (const rows of [8, 12, 16] as const) {
  for (const risk of ['low', 'medium', 'high'] as const) {
    let ret = 0
    for (let n = 1; n <= N; n++) ret += plinkoFromFloats(floats(server, client, n, rows), { rows, risk }).multiplier
    console.log(`  ${rows}/${risk.padEnd(6)} ${(plinkoRtp(rows, risk) * 100).toFixed(2)}% | ${(ret / N * 100).toFixed(2)}%`)
  }
}

console.log('\nWheel (analytic | empirical):')
for (const segments of [10, 20, 50] as const) {
  for (const risk of ['low', 'medium', 'high'] as const) {
    let ret = 0
    for (let n = 1; n <= N; n++) ret += wheelFromFloats(floats(server, client, n, 1), { segments, risk }).multiplier
    const ring = wheelRing(segments, risk)
    console.log(`  ${String(segments).padStart(2)}/${risk.padEnd(6)} ${(wheelRtp(segments, risk) * 100).toFixed(2)}% | ${(ret / N * 100).toFixed(2)}%  (ring len ${ring.length})`)
  }
}

// 5. Mines: board validity + RTP of "reveal k then cash out"
console.log('\nMines:')
for (const mineCount of [1, 3, 5, 24]) {
  let bad = 0
  for (let n = 1; n <= 20000; n++) {
    const m = minesFromFloats(floats(server, client, n, mineCount), mineCount)
    if (m.length !== mineCount || new Set(m).size !== mineCount || m.some(x => x < 0 || x > 24)) bad++
  }
  console.log(`  ${String(mineCount).padStart(2)} mines: ${bad === 0 ? 'boards valid' : `${bad} INVALID`}`)
}
// simulate reveal-3-then-cashout with 3 mines
{
  const mineCount = 3, picks = 3
  let ret = 0
  const target = minesMultiplier(mineCount, picks)
  for (let n = 1; n <= N; n++) {
    const mines = new Set(minesFromFloats(floats(server, client, n, mineCount), mineCount))
    // pick tiles 0,1,2 — any fixed strategy has the same EV
    const survived = [0, 1, 2].slice(0, picks).every(t => !mines.has(t))
    if (survived) ret += target
  }
  console.log(`  reveal ${picks} @ ${mineCount} mines → ${(ret / N * 100).toFixed(2)}% (payout ${target}x)`)
}

// 6. Crash distribution
console.log('\nCrash:')
{
  let ret2x = 0, instant = 0
  for (let n = 1; n <= N; n++) {
    const h = createHash('sha256').update(server + ':' + n).digest('hex')
    const cp = crashPointFromHashHex(h)
    if (cp >= 2) ret2x += 2
    if (cp <= 1.0) instant++
  }
  console.log(`  cash out at 2x → ${(ret2x / N * 100).toFixed(2)}%`)
  console.log(`  instant bust (1.00x) → ${(instant / N * 100).toFixed(2)}%`)
}
