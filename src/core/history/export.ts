// SPDX-License-Identifier: GPL-3.0-or-later
// The two files of an export (SPEC 5.2).
import { emit } from '../json/emitter'
import { isWritable } from '../editing/writable'
import type { HistoryEntry, Issue } from '../model'
import { importDocument } from '../security/safeImporter'
import { historyCsv } from './csv'
import { historyOrder } from './overview'

export type HistoryExport =
  | { type: 'ready'; json: Uint8Array; csv: Uint8Array }
  /** The log does not fit into one file (SPEC 4.9). Nothing may be written. */
  | { type: 'tooLarge' }
  /** An entry breaks a rule of SPEC 5.3; `issues` is empty if a text cannot be written at all. */
  | { type: 'refused'; issues: Issue[] }

// Too many exercises within one training are not a matter of the size of the log.
const isTooLarge = (issue: Issue) =>
  issue.code === 'security.too_large' || (issue.code === 'security.too_many' && issue.path === 'entries')

/** `exportedAt` in the notation of SPEC 5.3. The JSON file is read again to be sure that an import accepts it. */
export function exportHistory(entries: readonly HistoryEntry[], exportedAt: string): HistoryExport {
  const sorted = [...entries].sort(historyOrder)
  if (!isWritable(sorted)) return { type: 'refused', issues: [] }
  let text: string
  try {
    text = emit({ kind: 'history', exportedAt, entries: sorted }, 'file')
  } catch {
    return { type: 'refused', issues: [] }
  }
  const encoder = new TextEncoder()
  const json = encoder.encode(text)
  const result = importDocument(json, 'history')
  if (result.ok) return { type: 'ready', json, csv: encoder.encode(historyCsv(sorted)) }
  const errors = result.issues.filter((issue) => issue.severity === 'error')
  return errors.some(isTooLarge) ? { type: 'tooLarge' } : { type: 'refused', issues: errors }
}
