import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

/** JSON response that survives BigInt fields anywhere in the payload. */
export function json(data: unknown, init?: ResponseInit) {
  const body = JSON.stringify(data, (_key, value) =>
    typeof value === 'bigint' ? value.toString() : value,
  )
  return new NextResponse(body, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  })
}

interface StatusfulError {
  status?: number
  message: string
}

/**
 * Map a thrown error onto a response. Anything without an explicit `status` is
 * treated as a bug: logged in full, reported to the client as a generic 500 so we
 * never leak internals into a response body.
 */
export function fail(error: unknown) {
  const err = error as StatusfulError
  if (error instanceof ZodError) {
    return json({ error: error.issues[0]?.message ?? 'Invalid request' }, { status: 400 })
  }
  if (err?.status && err.status < 500) {
    return json({ error: err.message }, { status: err.status })
  }
  console.error('[api]', error)
  return json({ error: 'Something went wrong' }, { status: 500 })
}
