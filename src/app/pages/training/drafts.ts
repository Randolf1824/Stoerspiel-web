// SPDX-License-Identifier: GPL-3.0-or-later
// What is typed about a training survives a reload of the page (the SavedStateHandle of Android).
import type { HistoryForm } from '../../../core/history/form'

/** Far more than a field accepts. */
const KEPT_CHARS = 10_000

export type DraftKind = 'result' | 'log'

const key = (kind: DraftKind) => `stoerspiel.${kind}-draft`

/** null for another training than the one the draft was typed for. */
export function readDraft(kind: DraftKind, uuid: string): HistoryForm | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(key(kind)) ?? 'null') as Record<string, unknown> | null
    if (stored?.uuid !== uuid || typeof stored.partner !== 'string' || typeof stored.note !== 'string') return null
    return { partner: stored.partner, note: stored.note }
  } catch {
    return null
  }
}

export function keepDraft(kind: DraftKind, uuid: string, form: HistoryForm): void {
  try {
    const kept = { uuid, partner: form.partner.slice(0, KEPT_CHARS), note: form.note.slice(0, KEPT_CHARS) }
    sessionStorage.setItem(key(kind), JSON.stringify(kept))
  } catch {
    // Without storage the draft is only lost on a reload.
  }
}

export function dropDraft(kind: DraftKind): void {
  try {
    sessionStorage.removeItem(key(kind))
  } catch {
    // as above
  }
}
