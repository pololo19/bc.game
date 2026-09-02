# Lucky — a BC.Game-style crypto casino in Next.js

A working provably-fair casino platform: six original games, a multi-currency
ledger, live bet feed, chat, VIP rakeback and a browser-side fairness verifier.

**Balances are play money.** There is no blockchain integration, no KYC and no
withdrawal rail — see [Going real-money](#going-real-money) for what that would take.

## Run it

```bash
npm install
npm run setup     # prisma db push + seed
npm run dev
```

Open http://localhost:3000. Demo account — **player** / **password123**
(also `nakamoto`, `degen_dave`, `moonshot`, `tiltmaster`, `coldwallet`).

New accounts start with 1,000 USDT of demo credit; `/wallet` has a faucet for the
other five currencies.

## How the fairness works

Standard commit-reveal over HMAC-SHA256, the scheme BC.Game and Stake use.

1. The server generates a 32-byte `serverSeed` and publishes `sha256(serverSeed)`.
2. You choose a `clientSeed` — after the commitment exists, so the server can't
   steer it.
3. Every bet consumes the next `nonce`.
4. Bytes come from `HMAC_SHA256(serverSeed, "clientSeed:nonce:cursor")`, four bytes
   per uniform float.
5. Rotating seeds reveals the old `serverSeed`, making every bet under it
   recomputable.

The scheme has been checked end-to-end against a standalone Python implementation
written only from the description above (`scripts/verify-example.py`): it
reproduces the commitment hash and the exact outcome of real Dice, Limbo, Plinko,
Wheel and Mines bets from the revealed seeds.

`/fairness` recomputes bets **in your browser** with Web Crypto. It does not ask
the server for the answer — and it imports the exact same game-maths modules the
server uses (`src/lib/games/*`), so a verifier/server drift is impossible by
construction. Only the ~40-line byte-stream in `src/lib/rng-browser.ts` is
reimplemented against `provably-fair.ts`.

Crash uses a pre-committed **hash chain**: a terminal seed is hashed 2,000 times
and rounds are played in reverse order of generation, so `sha256(seed[i]) ===
seed[i-1]`. You can walk the whole history back to the published terminal hash and
confirm no round was reordered, inserted or skipped after the fact.

### House edge

1% on every game, implemented as `payout = fair_payout × 0.99` — never as a skewed
RNG. Limbo and Crash share one curve, `result = 0.99 / (1 - f)`, which gives
`P(result ≥ m) = 0.99 / m` — a flat 99% return at every multiplier a player picks.
Plinko and Wheel tables are asserted against that number at import time in
development (`plinkoRtp`, `wheelRtp`), so an edited table fails loudly rather than
silently changing the edge.

Payout multipliers are rounded, not floored, to 2dp. Flooring a *payout* biases
every settlement toward the house on top of the stated edge — it costs Mines about
0.5pp at low pick counts.

Measured over 200k simulated bets per configuration:

| Check | Result |
|---|---|
| Float stream mean | 0.50063 (expect 0.5) |
| Uniformity, χ² 9 dof | 7.05 — passes at p > 0.01 |
| Dice RTP (targets 10/50/90/98) | 99.06 / 99.09 / 98.75 / 98.16% |
| Limbo RTP (1.5/2/10/100×) | 99.23 / 99.13 / 98.72 / 99.00% |
| Plinko RTP (analytic, all 9 tables) | 98.91 – 99.12% |
| Wheel RTP (analytic, all 15 tables) | 99.00% exactly |
| Mines RTP (mean across pick counts) | 98.99 – 99.04% |
| Crash RTP cashing out at 2× | 98.92% |

Reproduce with the scripts under `scripts/`.

## Games

| Game | Type | RNG draw |
|---|---|---|
| Dice | instant | 1 float → 0.00–100.00 roll |
| Limbo | instant | 1 float → `0.99/(1-f)` |
| Mines | stateful | 5–24 floats → Fisher-Yates board |
| Plinko | instant | 8/12/16 floats → one bit per row |
| Wheel | instant | 1 float → segment index |
| Crash | multiplayer | hash chain, one round at a time |
| Trenball | multiplayer | no draw of its own — settles off the crash point |

Mines keeps the board server-side: the client only ever learns tiles it has
actually revealed, and the mine positions are returned only once the round ends.

The crash board (`src/components/games/CrashGame.tsx`) is the whole BC.Game-style
surface: the live chart with falling cash-out labels, the round-history strip with
its analysis modal and trend roadmap, a Manual/Auto bet panel with a full autobet
progression (on win / on loss, stop on profit / loss, bet count), a bet that can be
queued mid-round for the next one, and the Trenball tab. Trenball's four picks
overlap on purpose — a bust pays *crash* and *red*, a 12x round pays *green* and
*moon* — and each is priced to the same 99% on its own.

Every round's `sha256` commitment is published with the history, so any past round
can be checked from the strip without asking the server for the answer.

## Money handling

Balances are `BigInt` in minor units — 8 decimal places for every currency. No
floats touch a balance anywhere.

Every mutation goes through `src/lib/wallet.ts` and writes an append-only
`Transaction` row. Debits are a single atomic statement:

```ts
await tx.balance.updateMany({
  where: { userId, currency, amount: { gte: amount } },
  data: { amount: { decrement: amount } },
})
```

so two concurrent bets can't both pass a balance check only one of them could
afford. Nonce claiming uses the same trick (`{ increment: 1 }`, use the returned
value), so no two bets can share a nonce. A bet's whole lifecycle — nonce, debit,
payout, bet row, turnover, rakeback — is one database transaction.

## Architecture

```
src/
  lib/
    constants.ts        HOUSE_EDGE — no imports, safe in browser bundles
    provably-fair.ts    server RNG (Node crypto)
    rng-browser.ts      same byte stream via Web Crypto, for the verifier
    games/*.ts          pure maths: floats in, outcome out — shared both ways
    crash-chain.ts      server-only hash-chain generation
    bet-engine.ts       instant games: one transaction per bet
    mines-service.ts    stateful Mines rounds
    crash-engine.ts     the multiplayer round loop
    wallet.ts           ledger primitives
    events.ts           in-process pub/sub behind the SSE endpoints
  app/api/              route handlers
  components/games/     one component per game
```

The split that matters: `lib/games/*` never imports `crypto`, so the same file
runs on the server and in the verifier. Anything Node-only sits behind
`import 'server-only'`.

## Real-time

Server-Sent Events, not WebSockets — `/api/feed`, `/api/chat`, `/api/crash`. SSE
is one-way, which is all three of these need, and it survives proxies without
special config.

`src/lib/events.ts` is an in-process pub/sub. **This works for one Node process.**
Running more than one instance means replacing `publish`/`subscribe` with Redis
pub/sub or Postgres `LISTEN/NOTIFY` — nothing else in the app touches the
transport. The crash engine is likewise a single-process singleton; multi-instance
needs it extracted into one dedicated worker.

## Going real-money

What this codebase deliberately does not have, roughly in the order you'd need it:

- **A licence.** Curaçao, Anjouan, Isle of Man, Malta — jurisdiction dictates
  nearly everything below. This is the long pole, not the code.
- **KYC/AML**, sanctions screening, source-of-funds checks, suspicious-activity
  reporting.
- **Geo-blocking** for prohibited jurisdictions, enforced server-side.
- **Responsible gambling**: deposit and loss limits, session timers,
  self-exclusion, reality checks. Several licences make these mandatory.
- **On-chain deposits/withdrawals**: HD wallet per user, confirmation-depth
  policy, hot/cold split, withdrawal approval queue. `/api/wallet/faucet` is where
  a deposit watcher would credit accounts instead.
- **An RNG audit** from a lab such as GLI or iTech Labs.
- **Postgres**, migrations rather than `db push`, and the multi-instance changes
  above.

Rate limiting is also per-process and in-memory (chat, faucet); production wants
that in Redis.

## Stack

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind v4 · Prisma + SQLite ·
Zustand · jose (JWT sessions) · scrypt password hashing.

## Licence

Provided as-is for education and development. Operating a real-money gambling
service without the appropriate licence is a criminal offence in most
jurisdictions.
