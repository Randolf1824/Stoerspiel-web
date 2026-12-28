// SPDX-License-Identifier: GPL-3.0-or-later
// What the plan editor holds (SPEC 6.4). Entries are kept as in the file: an override that equals the value of the
// exercise is not stored. Indexes that do not exist change nothing.
import { isValidId } from '../ids'
import type { Exercise, Language, Plan, PlanEntry, Seconds } from '../model'
import { nameKey } from '../slug/names'
import { MIN_SECONDS, parseTypedDuration, stepDuration } from './durationStepper'
import { fileProblem } from './fileProblems'
import { DESCRIPTION_LENGTH, NAME_LENGTH, textProblems } from '../validation/textRules'

/** The most entries a plan file may have (SPEC 4.9). */
export const MAX_ENTRIES = 100

export type PlanField = 'id' | 'name' | 'description' | 'entries' | 'file'

export interface PlanFormError {
  field: PlanField
  code: string
  args: Record<string, string>
  /** index of the entry, if the problem belongs to one */
  entry?: number
}

export type PlanFormResult = { ok: true; plan: Plan } | { ok: false; errors: PlanFormError[] }

export interface PlanForm {
  id: string
  name: string
  language?: Language
  description: string
  entries: PlanEntry[]
}

type Exercises = ReadonlyMap<string, Exercise>

export const emptyPlanForm = (): PlanForm => ({ id: '', name: '', description: '', entries: [] })

export function planFormOf(plan: Plan): PlanForm {
  const form: PlanForm = { id: plan.id, name: plan.name, description: plan.description ?? '', entries: plan.entries }
  if (plan.language) form.language = plan.language
  return form
}

/** Index of a pause after the last entry, else null. It is ignored when running but kept in the file. */
export function ignoredPause(form: PlanForm): number | null {
  const last = form.entries.length - 1
  return last >= 0 && form.entries[last]!.pauseAfter !== undefined ? last : null
}

export const addEntry = (form: PlanForm, exerciseId: string): PlanForm =>
  ({ ...form, entries: [...form.entries, { exercise: exerciseId }] })

const exists = (form: PlanForm, index: number) => form.entries[index] !== undefined

export function removeEntry(form: PlanForm, index: number): PlanForm {
  return exists(form, index) ? { ...form, entries: form.entries.filter((_, i) => i !== index) } : form
}

/** Moves the entry at `from` so that it ends up at index `to`. */
export function moveEntry(form: PlanForm, from: number, to: number): PlanForm {
  if (!exists(form, from) || !exists(form, to) || from === to) return form
  const entries = [...form.entries]
  entries.splice(to, 0, ...entries.splice(from, 1))
  return { ...form, entries }
}

/** Replaces one override; undefined removes it. */
function override<K extends 'duration' | 'playerSwitch' | 'pauseAfter'>(
  form: PlanForm,
  index: number,
  key: K,
  value: PlanEntry[K],
): PlanForm {
  if (!exists(form, index)) return form
  const entries = form.entries.map((entry, i) => {
    if (i !== index) return entry
    const next: PlanEntry = { ...entry }
    if (value === undefined) delete next[key]
    else next[key] = value
    return next
  })
  return { ...form, entries }
}

/** `duration` per player; undefined or the value of the exercise means "from the exercise". */
export function withDuration(form: PlanForm, index: number, duration: Seconds | undefined, exercises: Exercises) {
  const own = exercises.get(form.entries[index]?.exercise ?? '')?.duration
  return override(form, index, 'duration', duration === own ? undefined : duration)
}

export function withPlayerSwitch(form: PlanForm, index: number, value: boolean | undefined, exercises: Exercises) {
  const own = exercises.get(form.entries[index]?.exercise ?? '')?.playerSwitch
  return override(form, index, 'playerSwitch', value === own ? undefined : value)
}

export const withPauseAfter = (form: PlanForm, index: number, pause: Seconds | undefined): PlanForm =>
  override(form, index, 'pauseAfter', pause)

/** The + and − buttons for the duration of an entry, starting from the value of the exercise. */
export function stepEntryDuration(form: PlanForm, index: number, step: number, exercises: Exercises): PlanForm {
  const entry = form.entries[index]
  if (!entry) return form
  const current = entry.duration ?? exercises.get(entry.exercise)?.duration
  return withDuration(form, index, stepDuration(current, step), exercises)
}

/** A typed time as the duration of an entry, or null if the text is none. */
export function typeEntryDuration(form: PlanForm, index: number, text: string, exercises: Exercises): PlanForm | null {
  const typed = parseTypedDuration(text.trim())
  return typed.ok ? withDuration(form, index, typed.seconds, exercises) : null
}

/** The + and − buttons for the pause: no pause, then the steps of the counter. */
export function stepPause(form: PlanForm, index: number, step: number): PlanForm {
  const entry = form.entries[index]
  if (!entry) return form
  const current = entry.pauseAfter
  let next: Seconds | undefined
  if (current === undefined) next = step > 0 ? MIN_SECONDS : undefined
  else if (step < 0 && current <= MIN_SECONDS) next = undefined
  else next = stepDuration(current, step)
  return withPauseAfter(form, index, next)
}

/** A typed pause, or null if the text is no time; nothing or 0 means no pause. */
export function typePause(form: PlanForm, index: number, text: string): PlanForm | null {
  const trimmed = text.trim()
  if (trimmed === '' || trimmed === '0') return withPauseAfter(form, index, undefined)
  const typed = parseTypedDuration(trimmed)
  return typed.ok ? withPauseAfter(form, index, typed.seconds) : null
}

export function validatePlan(
  form: PlanForm,
  takenIds: ReadonlySet<string> = new Set(),
  takenNames: ReadonlySet<string> = new Set(),
): PlanFormResult {
  const errors: PlanFormError[] = []
  const add = (field: PlanField, code: string, args: Record<string, string> = {}) =>
    errors.push({ field, code, args })

  const name = form.name.trim()
  const nameTaken = takenNames.has(nameKey(name))
  if (!isValidId(form.id)) add('id', 'id.invalid')
  else if (takenIds.has(form.id) && !nameTaken) add('id', 'id.taken')
  if (nameTaken) add('name', 'name.taken')
  for (const problem of textProblems(name, NAME_LENGTH)) add('name', problem.code, problem.args)
  const description = form.description.trim()
  for (const problem of textProblems(description, DESCRIPTION_LENGTH, true)) {
    add('description', problem.code, problem.args)
  }
  if (errors.length > 0) return { ok: false, errors }

  const plan: Plan = { kind: 'plan', id: form.id, name, entries: form.entries }
  if (form.language) plan.language = form.language
  if (description !== '') plan.description = description
  const problem = fileProblem(plan)
  if (!problem) return { ok: true, plan }
  const index = /entries\[([0-9]+)\]/.exec(problem.path)?.[1]
  const field = problem.path === 'entries' || problem.path.startsWith('entries[') ? 'entries' : 'file'
  const error: PlanFormError = { field, code: problem.code, args: problem.args }
  if (index !== undefined) error.entry = Number(index)
  return { ok: false, errors: [error] }
}
