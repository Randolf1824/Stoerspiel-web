// SPDX-License-Identifier: GPL-3.0-or-later
// Export and import of the training log (SPEC 5.2, 11.2).
import { exportHistory } from '../../core/history/export'
import { historyCsvName, historyJsonName, importableNames } from '../../core/history/files'
import { mergeHistory } from '../../core/history/merge'
import type { History, HistoryEntry, Issue } from '../../core/model'
import { importDocument, maxBytes } from '../../core/security/safeImporter'
import { timestampOf } from '../../core/timestamp'
import { UNREADABLE } from '../importing/session'
import type { Download } from '../sharing'
import type { FileStore } from '../storage/fileStore'

export type ExportOutcome =
  | 'done'
  /** a file of this day is there and the user has not agreed to replace it */
  | 'exists'
  | 'empty'
  | 'tooLarge'
  | 'refused'
  /** the folder is as it was before */
  | 'failed'
  /** it is not: a file is missing, or the two do not belong together */
  | 'failedPartly'

// A larger file under the name of an export is none, and it is not read into memory to be kept.
const MAX_OLD_BYTES = 16 * 1024 * 1024

/**
 * Writes the whole log as JSON and CSV, both files or none. `folder` is null with the browser storage: then both are
 * downloaded. `day` names the files and stays the same while the user is asked whether to replace them.
 */
export async function exportLog(
  entries: readonly HistoryEntry[],
  folder: FileStore | null,
  day: Date,
  overwrite: boolean,
  download: Download,
  now: Date = new Date(),
): Promise<ExportOutcome> {
  if (entries.length === 0) return 'empty'
  const names = [historyJsonName(day), historyCsvName(day)] as const
  const result = exportHistory(entries, timestampOf(now))
  if (result.type !== 'ready') return result.type
  const contents = [result.json, result.csv] as const
  if (!folder) {
    download(names[0], contents[0], 'application/json')
    download(names[1], contents[1], 'text/csv')
    return 'done'
  }
  const before: (Uint8Array | null)[] = []
  try {
    if (!overwrite && (await folder.list('history')).some((f) => (names as readonly string[]).includes(f.name))) {
      return 'exists'
    }
    for (const name of names) {
      const old = await folder.read('history', name, MAX_OLD_BYTES)
      if (old && old.length > MAX_OLD_BYTES) return 'failed'
      before.push(old)
    }
  } catch {
    return 'failed'
  }
  try {
    for (let i = 0; i < names.length; i++) await folder.write('history', names[i]!, contents[i]!)
    return 'done'
  } catch {
    let restored = true
    for (let i = names.length - 1; i >= 0; i--) {
      const name = names[i]!
      const old = before[i] ?? null
      try {
        if (!same(await folder.read('history', name, MAX_OLD_BYTES), old)) {
          if (old) await folder.write('history', name, old)
          else await folder.delete('history', name)
        }
      } catch {
        restored = false
      }
    }
    return restored ? 'failed' : 'failedPartly'
  }
}

const same = (a: Uint8Array | null, b: Uint8Array | null): boolean =>
  a === null || b === null ? a === b : a.length === b.length && a.every((byte, i) => byte === b[i])

/** The files of `history/` the import offers, newest first; null if the folder cannot be read. */
export async function importableFiles(folder: FileStore): Promise<string[] | null> {
  try {
    return importableNames((await folder.list('history')).map((f) => f.name))
  } catch {
    return null
  }
}

/** What waits for "take over". */
export type LogPreview =
  | { type: 'preview'; name: string; file: History; warnings: Issue[] }
  | { type: 'refused'; name: string; issues: Issue[] }

const refusedUnreadable = (name: string): LogPreview =>
  ({ type: 'refused', name, issues: [{ code: UNREADABLE, path: '', severity: 'error', args: {} }] })

function previewOf(name: string, bytes: Uint8Array | null): LogPreview {
  if (!bytes) return refusedUnreadable(name)
  const result = importDocument(bytes, 'history')
  if (result.ok && result.document.kind === 'history') {
    return { type: 'preview', name, file: result.document, warnings: result.warnings }
  }
  // Up to a thousand warnings can come before the error that matters.
  return { type: 'refused', name, issues: result.ok ? [] : result.issues.filter((i) => i.severity === 'error') }
}

export async function readBackup(folder: FileStore, name: string): Promise<LogPreview> {
  try {
    return previewOf(name, await folder.read('history', name, maxBytes('history')))
  } catch {
    return refusedUnreadable(name)
  }
}

/** A file the user has picked; never more than one byte beyond the limit is read. */
export async function readLogFile(file: File): Promise<LogPreview> {
  try {
    return previewOf(file.name, new Uint8Array(await file.slice(0, maxBytes('history') + 1).arrayBuffer()))
  } catch {
    return refusedUnreadable(file.name)
  }
}

export function previewCounts(file: History, uuids: ReadonlySet<string>): { added: number; known: number } {
  const merge = mergeHistory(file, uuids)
  return { added: merge.added.length, known: merge.known }
}
