import { destroySession } from '@/lib/session'
import { json, fail } from '@/lib/api'

export async function POST() {
  try {
    await destroySession()
    return json({ ok: true })
  } catch (error) {
    return fail(error)
  }
}
