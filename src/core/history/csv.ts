// SPDX-License-Identifier: GPL-3.0-or-later
// The table for spreadsheets (SPEC 5.2). It cannot be imported.
import { isWhiteSpace } from '../editing/whitespace'
import type { HistoryEntry, Seconds } from '../model'
import { exerciseCount } from './overview'

const COLUMNS = [
  'date', 'time', 'plan', 'active_time', 'aborted', 'exercises_completed', 'exercises_total', 'partner', 'note',
  'exercises',
]

const BYTE_ORDER_MARK = String.fromCharCode(0xfeff)

const two = (value: number) => String(value).padStart(2, '0')

/** `h:mm:ss` */
const clock = (seconds: Seconds) =>
  `${Math.floor(seconds / 3600)}:${two(Math.floor((seconds % 3600) / 60))}:${two(seconds % 60)}`

/** A spreadsheet would run a text that begins like a formula. */
function withoutFormula(text: string): string {
  const first = [...text].find((char) => !isWhiteSpace(char))
  const dangerous = (first !== undefined && '=+-@'.includes(first)) || text.startsWith('\t')
  return dangerous ? `'${text}` : text
}

function fields(entry: HistoryEntry): string[] {
  const count = exerciseCount(entry)
  return [
    entry.startedAt.slice(0, 10),
    entry.startedAt.slice(11, 16),
    withoutFormula(entry.planName),
    clock(entry.totalDuration),
    String(entry.aborted),
    String(count.completed),
    String(count.total),
    withoutFormula(entry.partner ?? ''),
    withoutFormula(entry.note ?? ''),
    withoutFormula(entry.exercises.map((exercise) => exercise.name.replaceAll(';', ',')).join('; ')),
  ]
}

const line = (values: string[]) => `${values.map((value) => `"${value.replaceAll('"', '""')}"`).join(',')}\r\n`

/** In the order of `entries`, with a byte order mark. */
export const historyCsv = (entries: readonly HistoryEntry[]): string =>
  BYTE_ORDER_MARK + line(COLUMNS) + entries.map((entry) => line(fields(entry))).join('')
