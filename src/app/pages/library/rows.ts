// SPDX-License-Identifier: GPL-3.0-or-later
// What the library shows of files it cannot use (SPEC 4.8, 6.1).
import { masked } from '../../../core/validation/textRules'
import { t } from '../../../i18n'
import type { LibraryFile } from '../../library/library'
import { fileMessage } from './errorTexts'

export interface BrokenRow {
  fileName: string
  /** what is wrong, where, and how much else */
  lines: string[]
}

export function brokenRows(files: readonly LibraryFile<unknown>[]): BrokenRow[] {
  return files.flatMap((file) => {
    if (file.status === 'valid') return []
    const fileName = masked(file.fileName)
    if (file.status === 'unreadable') return [{ fileName, lines: [t('library_unreadable')] }]
    const errors = file.issues
      .filter((issue) => issue.severity === 'error')
      .sort((a, b) => (a.line ?? 0) - (b.line ?? 0) || (a.column ?? 0) - (b.column ?? 0))
    const first = errors[0]
    if (!first) return [{ fileName, lines: [] }]
    const position = first.line !== undefined && first.column !== undefined
      ? t('library_position', first.line, first.column)
      : ''
    const lines = [
      fileMessage(first.code, first.args),
      [position, first.path, first.code].filter(Boolean).join(' · '),
    ]
    if (errors.length > 1) lines.push(t('library_more_errors', errors.length - 1))
    return [{ fileName, lines }]
  })
}
