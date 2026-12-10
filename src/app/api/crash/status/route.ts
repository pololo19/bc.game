import { crashEngine } from '@/lib/crash-engine'
import { json, fail } from '@/lib/api'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** Lightweight crash snapshot for bots — avoids holding an SSE stream. */
export async function GET() {
  try {
    await crashEngine.ensureRunning()
    const state = crashEngine.getState()
    if (!state) return json({ phase: 'boot', roundId: null, players: 0 })
    return json({
      phase: state.phase,
      roundId: state.roundId,
      players: state.players.length,
      phaseEndsAt: state.phaseEndsAt,
    })
  } catch (error) {
    return fail(error)
  }
}
