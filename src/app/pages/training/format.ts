// SPDX-License-Identifier: GPL-3.0-or-later
// What the screens of the training and the log write about a training (SPEC 6.7).
import { exerciseCount, partnerSuggestions } from '../../../core/history/overview'
import { clockTime } from '../../../core/library/library'
import { WEEKDAYS, type HistoryEntry, type Weekday } from '../../../core/model'
import type { Locale } from '../../../i18n'

/** The time as it was at its place: read as UTC and written as UTC, so that nothing is converted. */
const localDate = (startedAt: string): Date => new Date(`${startedAt.slice(0, 19)}Z`)

// Making a formatter takes a while, and the log writes many dates.
const formats = new Map<string, Intl.DateTimeFormat>()

export function formatStart(startedAt: string, locale: Locale, withYear: boolean): string {
  const key = `${locale} ${withYear}`
  let format = formats.get(key)
  if (!format) {
    format = new Intl.DateTimeFormat(locale, {
      weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      year: withYear ? 'numeric' : undefined, timeZone: 'UTC',
    })
    formats.set(key, format)
  }
  return format.format(localDate(startedAt))
}

export function monthName(year: number, month: number, locale: Locale, withYear: boolean): string {
  return new Intl.DateTimeFormat(locale, { month: 'long', year: withYear ? 'numeric' : undefined, timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 15)))
}

export const dayOf = (startedAt: string): number => Number(startedAt.slice(8, 10))

export const weekdayOf = (startedAt: string): Weekday => WEEKDAYS[(localDate(startedAt).getUTCDay() + 6) % 7]!

/** `time` is null if the exercise was not played at all. */
export interface PlayedExercise { name: string; time: string | null; finished: boolean }

export interface TrainingFacts {
  planName: string
  date: string
  activeTime: string
  completed: number
  total: number
  /** null for an aborted training */
  skipped: number | null
  aborted: boolean
  exercises: PlayedExercise[]
}

export function factsOf(entry: HistoryEntry, locale: Locale, withYear = false): TrainingFacts {
  return {
    planName: entry.planName,
    date: formatStart(entry.startedAt, locale, withYear),
    activeTime: clockTime(entry.totalDuration),
    ...exerciseCount(entry),
    aborted: entry.aborted,
    exercises: entry.exercises.map((e) => ({
      name: e.name,
      time: e.skipped && e.active === 0 ? null : clockTime(e.active),
      finished: !e.skipped,
    })),
  }
}

/** What stands in the field needs no row below it. */
export const suggestionsFor = (entries: readonly HistoryEntry[], typed: string): string[] =>
  partnerSuggestions(entries, typed).filter((name) => name !== typed.trim())

/** `mm:ss` as seconds: a countdown counts seconds only. */
export const wholeSeconds = (clock: string): string =>
  String(clock.split(':').reduce((sum, part) => sum * 60 + Number(part), 0))

/** An imported text can consist of spaces; that is as good as none. */
export const orNone = (text: string | undefined): string | null => text?.trim() || null
