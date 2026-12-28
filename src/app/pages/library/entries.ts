// SPDX-License-Identifier: GPL-3.0-or-later
// What the plan editor shows of its entries (SPEC 6.4; PlanEditorViewModel.render of the app).
import type { PlanForm } from '../../../core/editing/planForm'
import { ignoredPause } from '../../../core/editing/planForm'
import { clockTime } from '../../../core/library/library'
import type { Exercise } from '../../../core/model'

export interface EntryRow {
  title: string
  missing: boolean
  /** both players together; undefined if the exercise is missing */
  duration?: string
  switch: boolean
  pause?: string
  pauseIgnored: boolean
}

export function entryRows(form: PlanForm, exercises: ReadonlyMap<string, Exercise>): EntryRow[] {
  const ignored = ignoredPause(form)
  return form.entries.map((entry, index) => {
    const exercise = exercises.get(entry.exercise)
    const players = entry.playerSwitch ?? exercise?.playerSwitch ?? false
    return {
      title: exercise?.name ?? entry.exercise,
      missing: !exercise,
      duration: exercise ? clockTime((entry.duration ?? exercise.duration) * (players ? 2 : 1)) : undefined,
      switch: players,
      pause: entry.pauseAfter === undefined ? undefined : clockTime(entry.pauseAfter),
      pauseIgnored: index === ignored,
    }
  })
}
