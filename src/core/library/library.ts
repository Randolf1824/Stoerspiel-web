// SPDX-License-Identifier: GPL-3.0-or-later
// Total times, search, filter and sort of the library (SPEC 6.1, 6.4).
import { CATEGORIES } from '../model'
import type { Category, Exercise, Plan, PlanEntry, PlayStyle, Rubber, Seconds } from '../model'

/** `complete` is false if an exercise of the plan is missing: `duration` is then only a part. */
export interface PlanTotal { duration: Seconds; complete: boolean }

/**
 * Countdown + duration × (2 with a player switch) + pause for every entry; the last pause is not counted.
 * `countdown` is null if it is turned off.
 */
export function planTotal(
  entries: readonly PlanEntry[],
  exercises: ReadonlyMap<string, Exercise>,
  countdown: Seconds | null,
): PlanTotal {
  let duration = 0
  let complete = true
  entries.forEach((entry, index) => {
    const exercise = exercises.get(entry.exercise)
    if (!exercise) {
      complete = false
    } else {
      const players = (entry.playerSwitch ?? exercise.playerSwitch) ? 2 : 1
      duration += (countdown ?? 0) + (entry.duration ?? exercise.duration) * players
    }
    if (index < entries.length - 1) duration += entry.pauseAfter ?? 0
  })
  return { duration, complete }
}

/** The duration is per player, so changing players doubles it (SPEC 4.4). */
export const effectiveDuration = (exercise: Exercise): Seconds => exercise.duration * (exercise.playerSwitch ? 2 : 1)

/** `mm:ss`, the same in every language (SPEC 3). */
export function clockTime(seconds: Seconds): string {
  const two = (value: number) => String(value).padStart(2, '0')
  return `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`
}

export type LibrarySort = 'name' | 'category' | 'modified'

/** A document of the library together with what its file tells about it. */
export interface Listed<T> { item: T; fileName: string; lastModified: number }

/** An empty list does not restrict anything. */
export interface ExerciseFilter {
  query: string
  categories: readonly Category[]
  playStyles: readonly PlayStyle[]
  rubbers: readonly Rubber[]
}

export const NO_FILTER: ExerciseFilter = { query: '', categories: [], playStyles: [], rubbers: [] }

const contains = (text: string, query: string) => text.toLowerCase().includes(query.toLowerCase())

// An exercise without values suits everybody (SPEC 4.3).
const suits = <T>(values: readonly T[], selected: readonly T[]) =>
  selected.length === 0 || values.length === 0 || values.some((value) => selected.includes(value))

export function matchesFilter(exercise: Exercise, filter: ExerciseFilter): boolean {
  return contains(exercise.name, filter.query) &&
    (filter.categories.length === 0 || filter.categories.includes(exercise.category)) &&
    suits(exercise.playStyles, filter.playStyles) &&
    suits(exercise.rubbers, filter.rubbers)
}

type Order<T> = (a: Listed<T>, b: Listed<T>) => number

function byName<T extends { name: string }>(locale: string): Order<T> {
  const collator = new Intl.Collator(locale)
  return (a, b) => collator.compare(a.item.name, b.item.name)
}

const newestFirst = <T>(a: Listed<T>, b: Listed<T>) => b.lastModified - a.lastModified
const byFileName = <T>(a: Listed<T>, b: Listed<T>) => (a.fileName < b.fileName ? -1 : a.fileName > b.fileName ? 1 : 0)

function sorted<T>(items: Listed<T>[], ...orders: Order<T>[]): Listed<T>[] {
  return items.sort((a, b) => {
    for (const order of orders) {
      const result = order(a, b)
      if (result !== 0) return result
    }
    return 0
  })
}

export function queryExercises(
  items: readonly Listed<Exercise>[],
  filter: ExerciseFilter,
  sort: LibrarySort,
  locale: string,
): Listed<Exercise>[] {
  const name = byName<Exercise>(locale)
  const category: Order<Exercise> = (a, b) =>
    CATEGORIES.indexOf(a.item.category) - CATEGORIES.indexOf(b.item.category)
  const first: Order<Exercise>[] = sort === 'category' ? [category] : sort === 'modified' ? [newestFirst] : []
  return sorted(items.filter((listed) => matchesFilter(listed.item, filter)), ...first, name, byFileName)
}

/** Plans have no category, so that order is the one by name. */
export function queryPlans(
  items: readonly Listed<Plan>[],
  query: string,
  sort: LibrarySort,
  locale: string,
): Listed<Plan>[] {
  const first: Order<Plan>[] = sort === 'modified' ? [newestFirst] : []
  return sorted(items.filter((listed) => contains(listed.item.name, query)), ...first, byName<Plan>(locale), byFileName)
}
