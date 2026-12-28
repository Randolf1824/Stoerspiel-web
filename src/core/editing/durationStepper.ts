// SPDX-License-Identifier: GPL-3.0-or-later
// The + and − buttons of the duration counter (SPEC 6.2): steps of 30 s from 0:30 to 60:00.
import { parseDuration } from '../duration'
import type { Seconds } from '../model'

export const STEP_SECONDS = 30
export const MIN_SECONDS = 30
export const MAX_SECONDS = 60 * 60
export const DEFAULT_SECONDS = 5 * 60

/** `current` undefined starts at five minutes. A shorter value from a file only changes when stepped up. */
export function stepDuration(current: Seconds | undefined, step: number): Seconds {
  const base = current ?? DEFAULT_SECONDS
  if (base < MIN_SECONDS) return step > 0 ? MIN_SECONDS : base
  return Math.min(Math.max(base + step, MIN_SECONDS), MAX_SECONDS)
}

export type TypedDuration = { ok: true; seconds: Seconds } | { ok: false; error: 'syntax' | 'range' }

/** A time as typed into an editor: `1:30`, `90s` or `1m30s`. */
export function parseTypedDuration(text: string): TypedDuration {
  // The notation of the clock, as shown in lists, is accepted as well.
  const clock = /^([0-9]+):([0-5][0-9])$/.exec(text)
  if (!clock) return parseDuration(text, 'training')
  const total = Number(clock[1]) * 60 + Number(clock[2])
  if (!Number.isSafeInteger(total)) return { ok: false, error: 'range' }
  return parseDuration(`${total}s`, 'training')
}

/** The error code of a typed time (SPEC 4.11), or null if it is one. */
export function typingError(text: string): 'duration.syntax' | 'duration.out_of_range' | null {
  const parsed = parseTypedDuration(text.trim())
  if (parsed.ok) return null
  return parsed.error === 'syntax' ? 'duration.syntax' : 'duration.out_of_range'
}
