import { z } from 'zod'
import { createUser } from '@/lib/auth'
import { createSession } from '@/lib/session'
import { prisma } from '@/lib/db'
import { json, fail } from '@/lib/api'

const schema = z.object({
  username: z
    .string()
    .min(3, 'Username must be at least 3 characters')
    .max(20, 'Username must be at most 20 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username may only contain letters, numbers and underscores'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(200),
})

export async function POST(req: Request) {
  try {
    const body = schema.parse(await req.json())

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email: body.email.toLowerCase() }, { username: body.username }] },
      select: { email: true, username: true },
    })
    if (existing) {
      const field = existing.username === body.username ? 'Username' : 'Email'
      return json({ error: `${field} is already taken` }, { status: 409 })
    }

    const user = await createUser(body)
    await createSession({ userId: user.id, username: user.username })
    return json({ user: { id: user.id, username: user.username, email: user.email } })
  } catch (error) {
    return fail(error)
  }
}
