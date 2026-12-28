// SPDX-License-Identifier: GPL-3.0-or-later
// What the exercise editor holds while the user types (SPEC 6.2).
import { DURATION_RANGES, formatDuration } from '../duration'
import { isValidId } from '../ids'
import { PLAY_STYLES, RUBBERS } from '../model'
import type { Category, Diagram, Exercise, Language, PlayStyle, Rubber, Seconds } from '../model'
import { nameKey, withTail } from '../slug/names'
import { uniqueSlug } from '../slug/slug'
import { parseTypedDuration, stepDuration } from './durationStepper'
import { fileProblem } from './fileProblems'
import { DESCRIPTION_LENGTH, NAME_LENGTH, textProblems } from '../validation/textRules'

export type ExerciseField = 'id' | 'name' | 'category' | 'duration' | 'description' | 'file'

/** `code` and `args` as in `Issue` (SPEC 4.11), plus `id.taken` and `name.taken`. */
export interface FormError { field: ExerciseField; code: string; args: Record<string, string> }

export type FormResult = { ok: true; exercise: Exercise } | { ok: false; errors: FormError[] }

export interface ExerciseForm {
  id: string
  name: string
  category: Category | null
  /** as typed: `1m30s`, `90s` or `1:30` */
  duration: string
  playStyles: PlayStyle[]
  rubbers: Rubber[]
  playerSwitch: boolean
  language?: Language
  description: string
  diagram?: Diagram
}

export function emptyExerciseForm(): ExerciseForm {
  return {
    id: '', name: '', category: null, duration: '5m', playStyles: [], rubbers: [], playerSwitch: false, description: '',
  }
}

export function exerciseFormOf(exercise: Exercise): ExerciseForm {
  const form: ExerciseForm = {
    id: exercise.id,
    name: exercise.name,
    category: exercise.category,
    duration: formatDuration(exercise.duration),
    playStyles: [...exercise.playStyles],
    rubbers: [...exercise.rubbers],
    playerSwitch: exercise.playerSwitch,
    description: exercise.description ?? '',
  }
  if (exercise.language) form.language = exercise.language
  if (exercise.diagram) form.diagram = exercise.diagram
  return form
}

/**
 * `takenIds`: ids that this exercise must not take, empty when one is edited. `takenNames`: `nameKey` of the names of
 * other exercises, empty if the name has not changed.
 */
export function validateExercise(
  form: ExerciseForm,
  takenIds: ReadonlySet<string> = new Set(),
  takenNames: ReadonlySet<string> = new Set(),
): FormResult {
  const errors: FormError[] = []
  const add = (field: ExerciseField, code: string, args: Record<string, string> = {}) =>
    errors.push({ field, code, args })

  const name = form.name.trim()
  const nameTaken = takenNames.has(nameKey(name))
  if (!isValidId(form.id)) add('id', 'id.invalid')
  // A taken name says it already; the id only follows from the name.
  else if (takenIds.has(form.id) && !nameTaken) add('id', 'id.taken')
  if (nameTaken) add('name', 'name.taken')
  for (const problem of textProblems(name, NAME_LENGTH)) add('name', problem.code, problem.args)
  const description = form.description.trim()
  for (const problem of textProblems(description, DESCRIPTION_LENGTH, true)) {
    add('description', problem.code, problem.args)
  }
  if (form.category === null) add('category', 'schema.missing_field')
  const parsed = parseTypedDuration(form.duration.trim())
  if (!parsed.ok && parsed.error === 'syntax') add('duration', 'duration.syntax')
  if (!parsed.ok && parsed.error === 'range') {
    const { min, max } = DURATION_RANGES.training
    add('duration', 'duration.out_of_range', { min: formatDuration(min), max: formatDuration(max) })
  }
  if (errors.length > 0 || form.category === null || !parsed.ok) return { ok: false, errors }

  const exercise: Exercise = {
    kind: 'exercise',
    id: form.id,
    name,
    category: form.category,
    duration: parsed.seconds,
    // In the order of the tables (SPEC 4.3).
    playStyles: PLAY_STYLES.filter((value) => form.playStyles.includes(value)),
    rubbers: RUBBERS.filter((value) => form.rubbers.includes(value)),
    playerSwitch: form.playerSwitch,
  }
  if (form.language) exercise.language = form.language
  if (description !== '') exercise.description = description
  if (form.diagram) exercise.diagram = form.diagram
  const problem = fileProblem(exercise)
  if (problem) return { ok: false, errors: [{ field: 'file', code: problem.code, args: problem.args }] }
  return { ok: true, exercise }
}

/**
 * The form of a copy: the name gets `suffix` (for example "(Kopie)"), numbered if in use, and the id is the first
 * free one for that name.
 */
export function copyExerciseForm(
  form: ExerciseForm,
  suffix: string,
  takenIds: ReadonlySet<string>,
  takenNames: ReadonlySet<string> = new Set(),
): ExerciseForm {
  let name = withTail(form.name, ` ${suffix}`)
  const open = suffix.endsWith(')') ? suffix.slice(0, -1) : suffix
  for (let number = 2; takenNames.has(nameKey(name)); number++) name = withTail(form.name, ` ${open} ${number})`)
  return { ...form, name, id: uniqueSlug(name, takenIds) }
}

/** The duration as typed, if it is a valid one. */
export function parsedDuration(form: ExerciseForm): Seconds | undefined {
  const parsed = parseTypedDuration(form.duration.trim())
  return parsed.ok ? parsed.seconds : undefined
}

/** The + and − buttons. A text that is not a duration counts as the default. */
export function stepFormDuration(form: ExerciseForm, step: number): ExerciseForm {
  return { ...form, duration: formatDuration(stepDuration(parsedDuration(form), step)) }
}
