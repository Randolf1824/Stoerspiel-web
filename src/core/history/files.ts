// SPDX-License-Identifier: GPL-3.0-or-later
// The names of the exported files (SPEC 5.2). They are made from a date, never from a text.

// [0-9] so that only ASCII digits can ever match.
const EXPORT = /^training-log-([0-9]{4})-([0-9]{2})-([0-9]{2})\.(json|csv)$/

const two = (value: number) => String(value).padStart(2, '0')

/** The local date as `YYYY-MM-DD`. */
const isoDate = (date: Date) =>
  `${String(date.getFullYear()).padStart(4, '0')}-${two(date.getMonth() + 1)}-${two(date.getDate())}`

export const historyJsonName = (date: Date): string => `training-log-${isoDate(date)}.json`
export const historyCsvName = (date: Date): string => `training-log-${isoDate(date)}.csv`

/** Those of `names` that the import offers, newest first. Only the notation counts, not whether the day exists. */
export const importableNames = (names: readonly string[]): string[] =>
  names.filter((name) => EXPORT.exec(name)?.[4] === 'json').sort().reverse()

/** The day (`YYYY-MM-DD`) of an export file, or null if it is not one. */
export function historyFileDate(name: string): string | null {
  const match = EXPORT.exec(name)
  if (!match) return null
  const [, year, month, day] = match
  const date = new Date(0)
  date.setUTCFullYear(Number(year), Number(month) - 1, Number(day))
  const text = `${year}-${month}-${day}`
  return date.toISOString().slice(0, 10) === text ? text : null
}
