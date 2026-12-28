// SPDX-License-Identifier: GPL-3.0-or-later
// What one data folder holds (SPEC 4.8, 5.1).
import type { LocalLibrary } from '../../core/importing/importMerge'
import { WEEKDAYS, type Exercise, type Issue, type Plan, type Schedule, type Weekday } from '../../core/model'
import { nameKey } from '../../core/slug/names'

/** One file of the data folder, whether the app can use it or not. */
export type LibraryFile<T> = { fileName: string; lastModified: number } & (
  | { status: 'valid'; document: T; warnings: Issue[] }
  | { status: 'invalid'; issues: Issue[] }
  /** the storage did not hand out the content */
  | { status: 'unreadable' }
)

/** Sorted by file name. `schedule` is null if there is no file, which counts as an empty one (SPEC 4.10). */
export interface Library {
  exercises: LibraryFile<Exercise>[]
  plans: LibraryFile<Plan>[]
  schedule: LibraryFile<Schedule> | null
}

export type LibraryState =
  | { status: 'loading' }
  | { status: 'ready'; library: Library }
  /** the data folder cannot be listed */
  | { status: 'failed' }

export const documents = <T>(files: readonly LibraryFile<T>[]): T[] =>
  files.flatMap((file) => (file.status === 'valid' ? [file.document] : []))

export const exerciseMap = (library: Library): Map<string, Exercise> =>
  new Map(documents(library.exercises).map((e) => [e.id, e]))

const baseName = (fileName: string) => fileName.replace(/\.json$/i, '').toLowerCase()

/** The ids of all files, also those the app cannot use: a save over them is refused. */
export const takenIds = (files: readonly LibraryFile<unknown>[]): Set<string> =>
  new Set(files.map((file) => baseName(file.fileName)))

/** The keys of the names of the readable documents other than `except` (SPEC 6.2). */
export const takenNames = (files: readonly LibraryFile<{ id: string; name: string }>[], except?: string) =>
  new Set(documents(files).filter((d) => d.id !== except).map((d) => nameKey(d.name)))

/** The readable plans that contain the exercise. */
export const plansUsing = (library: Library, exerciseId: string): Plan[] =>
  documents(library.plans).filter((plan) => plan.entries.some((e) => e.exercise === exerciseId))

/** The days of the plan, Monday first; none if the schedule is missing or invalid (SPEC 6.4). */
export function daysOf(library: Library, planId: string): Weekday[] {
  const schedule = library.schedule?.status === 'valid' ? library.schedule.document : null
  return schedule ? WEEKDAYS.filter((day) => schedule.days[day] === planId) : []
}

function byId<T>(files: readonly LibraryFile<T>[]): Map<string, T | null> {
  const result = new Map<string, T | null>()
  for (const file of files) {
    const id = baseName(file.fileName)
    // Two names that differ only in case are one file on some systems: then neither may be touched.
    result.set(id, !result.has(id) && file.status === 'valid' ? file.document : null)
  }
  return result
}

/** The files by the id in their name, as an import compares against them. */
export const localFiles = (library: Library): LocalLibrary =>
  ({ exercises: byId(library.exercises), plans: byId(library.plans) })
