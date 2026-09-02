/**
 * Fisher-Yates over `size` indices driven by pre-drawn floats, so a shuffle is
 * reproducible from the seed triple alone — and identical in Node and the browser.
 */
export function shuffleFromFloats(floats: number[], size: number, take: number): number[] {
  const pool = Array.from({ length: size }, (_, i) => i)
  const picked: number[] = []
  for (let i = 0; i < take; i++) {
    const remaining = size - i
    // Guard against the (vanishingly unlikely) float === 1 case.
    const index = Math.min(Math.floor(floats[i] * remaining), remaining - 1)
    picked.push(pool[index])
    pool[index] = pool[remaining - 1]
  }
  return picked
}
