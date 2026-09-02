import { requireUser } from '@/lib/auth'
import { activeGame } from '@/lib/mines-service'
import { json, fail } from '@/lib/api'

export async function GET() {
  try {
    const user = await requireUser()
    return json({ game: await activeGame(user.id) })
  } catch (error) {
    return fail(error)
  }
}
