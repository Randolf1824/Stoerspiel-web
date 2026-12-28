// SPDX-License-Identifier: GPL-3.0-or-later
// What the user types about a training, after it or later (SPEC 6.7).
import { trimWhiteSpace } from '../editing/whitespace'
import type { HistoryEntry } from '../model'
import { NOTE_LENGTH, PARTNER_LENGTH, textProblems } from '../validation/textRules'

export interface HistoryForm { partner: string; note: string }

export interface HistoryFormError { field: 'partner' | 'note'; code: string; args: Record<string, string> }

export type HistoryFormResult =
  /** The texts as they are to be saved; absent means left out. */
  | { ok: true; partner?: string; note?: string }
  | { ok: false; errors: HistoryFormError[] }

export const historyFormOf = (entry: HistoryEntry): HistoryForm =>
  ({ partner: entry.partner ?? '', note: entry.note ?? '' })

// Trimmed last: a removed character may have hidden space at the edge.
const clean = (text: string) => trimWhiteSpace(text.replace(/\r\n?/g, '\n').replace(/\p{Surrogate}/gu, ''))

export function validateHistoryForm(form: HistoryForm): HistoryFormResult {
  const partner = clean(form.partner)
  const note = clean(form.note)
  const errors: HistoryFormError[] = [
    ...textProblems(partner, PARTNER_LENGTH).map((p) => ({ field: 'partner' as const, ...p })),
    ...textProblems(note, NOTE_LENGTH, true).map((p) => ({ field: 'note' as const, ...p })),
  ]
  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, ...(partner !== '' && { partner }), ...(note !== '' && { note }) }
}

/** The entry with the partner and note of a valid form. */
export function applyHistoryForm(entry: HistoryEntry, result: { partner?: string; note?: string }): HistoryEntry {
  const next: HistoryEntry = { ...entry }
  delete next.partner
  delete next.note
  if (result.partner !== undefined) next.partner = result.partner
  if (result.note !== undefined) next.note = result.note
  return next
}
