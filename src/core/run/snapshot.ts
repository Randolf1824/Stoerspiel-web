// SPDX-License-Identifier: GPL-3.0-or-later
// The running training and its result as they are stored (SPEC 5.4, 11.2). Everything read back is checked like
// data from outside; documents go through the SafeImporter.
import { decodeSounds, encodeSounds } from '../audio/tones'
import { emit } from '../json/emitter'
import type { History, HistoryEntry } from '../model'
import { importDocument } from '../security/safeImporter'
import { isValidTimestamp } from '../timestamp'
import type { Snapshot } from './controller'

/** Plain values only, so that it can be stored as it is. */
export interface StoredSnapshot {
  bundle: string
  countdown: number
  warning: boolean
  sounds: string[]
  startedAt: string
  index: number
  elapsedMs: number
  remainingMs: number
  activeMs: number[]
  skipped: number[]
}

export function encodeSnapshot({ bundle, options, startedAt, state }: Snapshot): StoredSnapshot {
  return {
    bundle: emit(bundle, 'compact'),
    countdown: options.countdown ?? 0,
    warning: options.warning,
    sounds: encodeSounds(options.sounds),
    startedAt,
    index: state.index,
    elapsedMs: state.elapsedMs,
    remainingMs: state.remainingMs,
    activeMs: [...state.activeMs],
    skipped: [...state.skipped],
  }
}

// A plan has at most 100 entries (SPEC 4.9).
const MAX_ENTRIES = 100
const MAX_COUNTDOWN = 30

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0
const isCounts = (value: unknown): value is number[] =>
  Array.isArray(value) && value.length <= MAX_ENTRIES && value.every(isCount)

/** null if anything is wrong. The training comes back paused. */
export function decodeSnapshot(stored: unknown): Snapshot | null {
  if (typeof stored !== 'object' || stored === null) return null
  const v = stored as Partial<Record<keyof StoredSnapshot, unknown>>
  if (
    typeof v.bundle !== 'string' || !isCount(v.countdown) || v.countdown > MAX_COUNTDOWN ||
    typeof v.warning !== 'boolean' || !Array.isArray(v.sounds) ||
    typeof v.startedAt !== 'string' || !isValidTimestamp(v.startedAt) ||
    !isCount(v.index) || !isCount(v.elapsedMs) || !isCount(v.remainingMs) ||
    !isCounts(v.activeMs) || !isCounts(v.skipped)
  ) return null
  const result = importDocument(new TextEncoder().encode(v.bundle), 'bundle')
  if (!result.ok || result.document.kind !== 'bundle') return null
  return {
    bundle: result.document,
    options: { countdown: v.countdown === 0 ? null : v.countdown, warning: v.warning, sounds: decodeSounds(v.sounds) },
    startedAt: v.startedAt,
    state: {
      index: v.index,
      elapsedMs: v.elapsedMs,
      remainingMs: v.remainingMs,
      paused: true,
      finished: false,
      activeMs: [...v.activeMs],
      skipped: [...v.skipped],
    },
  }
}

export const encodeResult = (history: History): string => emit(history, 'compact')

/** The training that waits for "Save" or "Discard", or null. */
export function decodeResult(stored: unknown): HistoryEntry | null {
  if (typeof stored !== 'string') return null
  const result = importDocument(new TextEncoder().encode(stored), 'history')
  if (!result.ok || result.document.kind !== 'history' || result.document.entries.length !== 1) return null
  return result.document.entries[0]!
}
