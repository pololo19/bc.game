import { z } from 'zod'
import { authenticate } from '@/lib/auth'
import { createSession } from '@/lib/session'
import { json, fail } from '@/lib/api'

const schema = z.object({
  identifier: z.string().min(1, 'Enter your username or email'),
  password: z.string().min(1, 'Enter your password'),
})

export async function POST(req: Request) {
  try {
    const { identifier, password } = schema.parse(await req.json())
    const user = await authenticate(identifier, password)
    // Deliberately vague: don't reveal whether the account exists.
    if (!user) return json({ error: 'Invalid credentials' }, { status: 401 })

    await createSession({ userId: user.id, username: user.username })
    return json({ user: { id: user.id, username: user.username, email: user.email } })
  } catch (error) {
    return fail(error)
  }
}
