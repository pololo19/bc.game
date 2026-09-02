/**
 * Browser mirror of `provably-fair.ts`, built on Web Crypto so the fairness page
 * can recompute a bet entirely in the user's own machine — no server round trip,
 * nothing to take on trust.
 *
 * The byte construction is identical to the server's; the *game* maths is not
 * duplicated at all, it is imported from `lib/games/*` and shared. If the two
 * ever disagreed, it would be here, and this file is 40 lines long.
 */

const encoder = new TextEncoder()

async function hmacSha256(key: string, message: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message))
  return new Uint8Array(signature)
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Draw `count` uniform floats in [0,1) — same construction as the server. */
export async function floatsBrowser(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  count: number,
): Promise<number[]> {
  const bytes: number[] = []
  let cursor = 0
  while (bytes.length < count * 4) {
    const digest = await hmacSha256(serverSeed, `${clientSeed}:${nonce}:${cursor}`)
    bytes.push(...digest)
    cursor++
  }

  const out: number[] = []
  for (let i = 0; i < count; i++) {
    let value = 0
    for (let j = 0; j < 4; j++) value += bytes[i * 4 + j] / 256 ** (j + 1)
    out.push(value)
  }
  return out
}
