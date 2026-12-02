import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { fromMinor } from '@/lib/currencies'
import {
  ensureReferralCode,
  REFERRAL_CURRENCY,
  REFERRAL_REFEREE_BONUS,
  REFERRAL_REFERRER_BONUS,
} from '@/lib/referral'
import { json, fail } from '@/lib/api'

export async function GET() {
  try {
    const user = await requireUser()
    const code = await ensureReferralCode(user.id)

    const [rewards, inviteCount] = await Promise.all([
      prisma.referralReward.findMany({
        where: { referrerId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          referee: { select: { id: true, username: true, avatar: true, createdAt: true } },
        },
      }),
      prisma.user.count({ where: { referredById: user.id } }),
    ])

    let earnedMinor = 0n
    for (const row of rewards) earnedMinor += row.referrerBonus

    return json({
      code,
      inviteCount,
      earned: fromMinor(earnedMinor, REFERRAL_CURRENCY),
      currency: REFERRAL_CURRENCY,
      bonuses: {
        referrer: fromMinor(REFERRAL_REFERRER_BONUS, REFERRAL_CURRENCY),
        referee: fromMinor(REFERRAL_REFEREE_BONUS, REFERRAL_CURRENCY),
      },
      invites: rewards.map((r) => ({
        id: r.id,
        username: r.referee.username,
        avatar: r.referee.avatar,
        bonus: fromMinor(r.referrerBonus, r.currency),
        currency: r.currency,
        joinedAt: r.createdAt.toISOString(),
      })),
    })
  } catch (error) {
    return fail(error)
  }
}
