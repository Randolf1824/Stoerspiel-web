// SPDX-License-Identifier: GPL-3.0-or-later
// Durations (SPEC 4.2, 5.3).
import type { Seconds } from './model'

export type DurationRange = 'training' | 'history'

export const DURATION_RANGES: Record<DurationRange, { min: Seconds; max: Seconds }> = {
  training: { min: 5, max: 60 * 60 },
  history: { min: 0, max: 24 * 60 * 60 },
}

export type DurationResult = { ok: true; seconds: Seconds } | { ok: false; error: 'syntax' | 'range' }

// No leading zeros. [0-9] so that only ASCII digits can match.
const SINGLE = /^(0|[1-9][0-9]*)([ms])$/
// Combined form: at least one minute and 1 to 59 seconds.
const COMBINED = /^([1-9][0-9]*)m([1-9]|[1-5][0-9])s$/

/** File notation, as short as possible: 90 becomes `1m30s`. */
export function formatDuration(seconds: Seconds): string {
  if (!Number.isInteger(seconds) || seconds < 0) throw new RangeError(`not a duration: ${seconds}`)
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  if (minutes === 0) return `${rest}s`
  return rest === 0 ? `${minutes}m` : `${minutes}m${rest}s`
}

export function parseDuration(text: string, range: DurationRange): DurationResult {
  let total: number
  const single = SINGLE.exec(text)
  if (single) {
    total = Number(single[1]) * (single[2] === 'm' ? 60 : 1)
  } else {
    const combined = COMBINED.exec(text)
    if (!combined) return { ok: false, error: 'syntax' }
    total = Number(combined[1]) * 60 + Number(combined[2])
  }
  // Huge digit strings become large numbers or Infinity, both of which are out of range.
  const { min, max } = DURATION_RANGES[range]
  return total >= min && total <= max ? { ok: true, seconds: total } : { ok: false, error: 'range' }
}
