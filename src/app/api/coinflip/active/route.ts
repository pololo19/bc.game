import { currentUser } from '@/lib/auth'
import { activeCoinflip } from '@/lib/coinflip-service'
import { json, fail } from '@/lib/api'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const user = await currentUser()
    if (!user) return json({ game: null })
    return json({ game: activeCoinflip(user.id) })
  } catch (error) {
    return fail(error)
  }
}
