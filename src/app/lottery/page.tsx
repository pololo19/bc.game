import type { Metadata } from 'next'
import { LotteryRoom } from '@/components/lottery/LotteryRoom'

export const metadata: Metadata = { title: 'Lottery' }

export default function LotteryPage() {
  return (
    <div className="mx-auto w-full max-w-[1430px] space-y-6 px-3 py-4 sm:px-10 sm:py-6">
      <header>
        <h1 className="text-2xl font-bold text-ink">Lottery</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
          Choose your numbers, buy a ticket, and every prize is a fixed multiple of the ticket price
          — what you win never depends on how many other people played. The draw is committed to a
          hashed seed before tickets go on sale.
        </p>
      </header>

      <LotteryRoom />
    </div>
  )
}
