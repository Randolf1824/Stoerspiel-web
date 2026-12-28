// SPDX-License-Identifier: GPL-3.0-or-later
// What the plan preview shows (SPEC 6.0), ported from the Android PlanPreviewViewModel.
import { clockTime, planTotal } from '../../../core/library/library'
import { CATEGORIES, type Category, type Exercise, type Plan, type Seconds } from '../../../core/model'
import type { Rename } from '../../library/repository'

export interface PreviewRow {
  number: number
  /** the name of the exercise, or its id if it is missing */
  title: string
  /** with a player switch for both players; undefined if the exercise is missing */
  duration?: string
  switch: boolean
  pause?: string
}

export interface PreviewModel {
  total: string
  /** false if an exercise is missing, so that `total` is only a part */
  complete: boolean
  pauses: number
  rows: PreviewRow[]
  /** what `total` is made of; `countdown` is undefined if it is turned off */
  parts: { practice: string; pauses: string; countdown?: string }
  /** the practice time by category, `share` of the whole practice time */
  categories: { category: Category; duration: string; share: number }[]
}

export function previewModel(
  plan: Plan,
  exercises: ReadonlyMap<string, Exercise>,
  countdown: Seconds | null,
): PreviewModel {
  const total = planTotal(plan.entries, exercises, countdown)
  const rows = plan.entries.map((entry, index): PreviewRow => {
    const exercise = exercises.get(entry.exercise)
    const players = exercise !== undefined && (entry.playerSwitch ?? exercise.playerSwitch)
    return {
      number: index + 1,
      title: exercise?.name ?? entry.exercise,
      duration: exercise && clockTime((entry.duration ?? exercise.duration) * (players ? 2 : 1)),
      switch: players,
      pause: entry.pauseAfter && index < plan.entries.length - 1 ? clockTime(entry.pauseAfter) : undefined,
    }
  })
  const byCategory = new Map<Category, Seconds>()
  let practice = 0
  let pauses = 0
  let counted = 0
  plan.entries.forEach((entry, index) => {
    if (index < plan.entries.length - 1) pauses += entry.pauseAfter ?? 0
    const exercise = exercises.get(entry.exercise)
    if (!exercise) return
    const seconds = (entry.duration ?? exercise.duration) * ((entry.playerSwitch ?? exercise.playerSwitch) ? 2 : 1)
    byCategory.set(exercise.category, (byCategory.get(exercise.category) ?? 0) + seconds)
    practice += seconds
    counted += countdown ?? 0
  })
  return {
    parts: {
      practice: clockTime(practice),
      pauses: clockTime(pauses),
      countdown: countdown ? clockTime(counted) : undefined,
    },
    categories: CATEGORIES.filter((category) => byCategory.has(category)).map((category) => {
      const seconds = byCategory.get(category)!
      return { category, duration: clockTime(seconds), share: seconds / practice }
    }),
    total: clockTime(total.duration),
    complete: total.complete,
    pauses: rows.filter((row) => row.pause).length,
    rows,
  }
}

/** The id of the plan by now: saving it under another name changes it (SPEC 6.2). */
export const currentPlanId = (id: string, renames: readonly Rename[], since: number): string =>
  renames.slice(since).reduce((now, r) => (r.kind === 'plan' && r.from === now ? r.to : now), id)
