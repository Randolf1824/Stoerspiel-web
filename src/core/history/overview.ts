// SPDX-License-Identifier: GPL-3.0-or-later
// Figures, order and months of the log, and the suggestions for the partner (SPEC 5.2, 6.7).
import type { HistoryEntry } from '../model'
import { nameKey } from '../slug/names'

const MAX_SUGGESTIONS = 5
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** By local time without converting, then by `uuid`. The log itself shows the reverse. */
export const historyOrder = (a: HistoryEntry, b: HistoryEntry): number =>
  compare(a.startedAt.slice(0, 19), b.startedAt.slice(0, 19)) || compare(a.uuid, b.uuid)

const newestFirst = (entries: readonly HistoryEntry[]) => [...entries].sort((a, b) => historyOrder(b, a))

/** `skipped` is null for an aborted training, which does not tell skipped exercises from those not reached. */
export interface ExerciseCount { completed: number; total: number; skipped: number | null }

export function exerciseCount(entry: HistoryEntry): ExerciseCount {
  const completed = entry.exercises.filter((exercise) => !exercise.skipped).length
  const total = entry.exercises.length
  return { completed, total, skipped: entry.aborted ? null : total - completed }
}

/** The trainings of one month (1 to 12), newest first. */
export interface HistoryMonth { year: number; month: number; entries: HistoryEntry[] }

export function months(entries: readonly HistoryEntry[]): HistoryMonth[] {
  const result: HistoryMonth[] = []
  for (const entry of newestFirst(entries)) {
    const year = Number(entry.startedAt.slice(0, 4))
    const month = Number(entry.startedAt.slice(5, 7))
    const current = result[result.length - 1]
    if (current && current.year === year && current.month === month) current.entries.push(entry)
    else result.push({ year, month, entries: [entry] })
  }
  return result
}

/** The line above the log: whole hours of the active time and the remaining minutes, rounded down. */
export interface MonthSummary {
  year: number
  month: number
  trainings: number
  hours: number
  minutes: number
  /** the month is not in the current year, which then has to be named */
  otherYear: boolean
}

/** For the newest month with trainings; null if there are none. */
export function monthSummary(entries: readonly HistoryEntry[], today: Date): MonthSummary | null {
  const newest = months(entries)[0]
  if (!newest) return null
  const minutes = Math.floor(newest.entries.reduce((sum, entry) => sum + entry.totalDuration, 0) / 60)
  return {
    year: newest.year,
    month: newest.month,
    trainings: newest.entries.length,
    hours: Math.floor(minutes / 60),
    minutes: minutes % 60,
    otherYear: newest.year !== today.getFullYear(),
  }
}

/** Partners of earlier trainings that begin with `typed`, last used first, each in its last spelling. */
export function partnerSuggestions(entries: readonly HistoryEntry[], typed: string): string[] {
  const start = nameKey(typed)
  const found = new Map<string, string>()
  for (const entry of newestFirst(entries)) {
    const partner = entry.partner?.trim()
    if (partner && !found.has(nameKey(partner))) found.set(nameKey(partner), partner)
  }
  return [...found].filter(([key]) => key.startsWith(start)).slice(0, MAX_SUGGESTIONS).map(([, name]) => name)
}
