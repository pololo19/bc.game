/**
 * Classic or Trenball — the crash board's one market switch.
 *
 * BC.Game sits it above the round's bet list, and it moves BOTH halves of the
 * screen together: the bet board under the chart and the list beside it always
 * show the same market. So the value is owned by `CrashGame` and handed down,
 * rather than each panel keeping a switch of its own — which is what previously
 * let the list say Trenball while the board was still taking classic bets.
 */
export type CrashMode = 'classic' | 'trenball'

/** Screen order, and the labels the switch renders. */
export const CRASH_MODES: { value: CrashMode; label: string }[] = [
  { value: 'classic', label: 'Classic' },
  { value: 'trenball', label: 'Trenball' },
]
