import type { Metadata } from 'next'
import { FlaskConical } from 'lucide-react'
import { PredictionPanel } from '@/components/predictions/PredictionPanel'

export const metadata: Metadata = {
  title: 'Price Predictions',
  description:
    'Call the next 40 seconds up or down on a simulated, provably fair price feed. Correct calls pay 1.98x; a flat close is refunded.',
}

export default function PredictionsPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold">Price Predictions</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
          Every round takes bets for 20 seconds, locks an open price, then runs for 40 seconds. Call
          the close correctly and you are paid 1.98x — a 1% edge, the same as every other game here.
          A close that lands exactly on the open price is a tie and your stake is refunded in full.
        </p>
      </header>

      {/*
        The single most important thing on this page. It is a banner above the
        fold, repeated on the chart and under it — never a tooltip, never a
        footnote. Nothing here is a real market price and the UI has to say so
        before anyone puts money on it.
      */}
      <section className="flex items-start gap-3 rounded-card border border-gold/40 bg-gold/10 p-4">
        <FlaskConical className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden />
        <div>
          <h2 className="text-sm font-bold text-gold">
            These are simulated prices, not real market data
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
            BTC, ETH and SOL here are labels on a random walk generated on our own server. They are
            not quotes, they track no exchange, and they will not match what those coins are actually
            trading at. That is deliberate: a real exchange print cannot be audited by you, but a
            path derived from a seed we hash and publish <em>before</em> betting opens can be
            recomputed tick for tick once we reveal that seed. Nothing on this page is investment
            information or a market signal.
          </p>
        </div>
      </section>

      <PredictionPanel />
    </div>
  )
}
