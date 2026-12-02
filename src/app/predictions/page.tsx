import type { Metadata } from 'next'
import { PredictionPanel } from '@/components/predictions/PredictionPanel'

export const metadata: Metadata = {
  title: 'Up & Down',
  description:
    'Call the next move up or down on live BTC / ETH / SOL prices. Correct calls pay 1.98x; a flat close is refunded.',
}

export default function PredictionsPage() {
  return (
    <div className="bz-game mx-auto w-full max-w-[1430px] space-y-3 px-3 py-4 sm:px-10 sm:py-5">
      <PredictionPanel />
    </div>
  )
}
