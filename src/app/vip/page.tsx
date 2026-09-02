import type { Metadata } from 'next'
import { VipBadge } from '@/components/art/Icons'
import { VIP_TIERS } from '@/lib/vip'

export const metadata: Metadata = { title: 'VIP Club' }

export default function VipPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold">VIP Club</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
          Rakeback returns a share of the house edge on every bet you place — win or lose. It is
          credited instantly, not held in a separate balance. At a 1% edge, 20% rakeback gives back
          0.2% of everything you wager.
        </p>
      </header>

      <div className="panel overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line-soft text-left text-xs text-faint">
              <th className="px-4 py-3 font-medium">Tier</th>
              <th className="px-4 py-3 text-right font-medium">Wager required</th>
              <th className="px-4 py-3 text-right font-medium">Rakeback</th>
              <th className="px-4 py-3 text-right font-medium">Effective edge</th>
            </tr>
          </thead>
          <tbody>
            {VIP_TIERS.map((tier) => (
              <tr key={tier.level} className="border-b border-line-soft/60 last:border-0">
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2.5 font-semibold">
                    <VipBadge level={tier.level} className="size-7" />
                    {tier.name}
                  </span>
                </td>
                <td className="tabular px-4 py-3 text-right text-muted">
                  ${tier.requiredUsd.toLocaleString()}
                </td>
                <td className="tabular px-4 py-3 text-right font-semibold text-brand">
                  {(tier.rakeback * 100).toFixed(0)}%
                </td>
                <td className="tabular px-4 py-3 text-right text-muted">
                  {((1 - tier.rakeback) * 1).toFixed(2)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
