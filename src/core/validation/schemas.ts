// SPDX-License-Identifier: GPL-3.0-or-later
// One function per object of SPEC 4.4 to 4.10. Every field is read even if another one failed, so that all
// issues are collected. The result is undefined if a required value is unusable.
import {
  CATEGORIES, HANDS, LANGUAGES, PLAY_STYLES, RUBBERS, SPINS, STROKES, WEEKDAYS,
  type Arrow, type Bundle, type Diagram, type Exercise, type Marker, type Plan, type PlanEntry, type Point,
  type Schedule, type StrokeLabel,
} from '../model'
import { compacted, type Fields, type Value } from './reading'
import { DESCRIPTION_LENGTH, LABEL_LENGTH, NAME_LENGTH } from './textRules'

const BALL_NUMBER = { min: 1, max: 99 }
const BEND = { min: -100, max: 100 }
const TIMES = { min: 1, max: 10 }
const MAX_ALSO = 9
const X_RANGE = { min: -250, max: 250 }
const Y_RANGE = { min: -400, max: 400 }
const MAX_EXERCISES = 200
const MAX_ENTRIES = 100
const MAX_ARROWS = 50
const MAX_MARKERS = 50
const MAX_STROKES = 50

const present = <T>(values: (T | undefined)[]): T[] => values.filter((value): value is T => value !== undefined)

export function readExercise(fields: Fields, fileName?: string): Exercise | undefined {
  const id = documentId(fields, fileName)
  const name = fields.required('name')?.text(NAME_LENGTH)
  const category = fields.required('category')?.enumValue(CATEGORIES)
  const playStyles = fields.optional('play_styles')?.enumList(PLAY_STYLES) ?? []
  const rubbers = fields.optional('rubbers')?.enumList(RUBBERS) ?? []
  const duration = fields.required('duration')?.duration()
  const playerSwitch = fields.optional('player_switch')?.boolean() ?? false
  const language = fields.optional('language')?.enumValue(LANGUAGES)
  const description = readDescription(fields)
  const diagramFields = fields.optional('diagram')?.obj()
  const diagram = diagramFields && readDiagram(diagramFields)
  fields.done()
  if (id === undefined || name === undefined || category === undefined || duration === undefined) return undefined
  return compacted<Exercise>({
    kind: 'exercise', id, name, category, duration, playStyles, rubbers, playerSwitch, language, description, diagram,
  })
}

function documentId(fields: Fields, fileName?: string): string | undefined {
  const value = fields.required('id')
  const id = value?.id()
  if (value && id !== undefined && fileName !== undefined && fileName !== `${id}.json`) {
    value.error('id.filename_mismatch', { id })
  }
  return id
}

function readDescription(fields: Fields): string | undefined {
  return fields.optional('description')?.text(DESCRIPTION_LENGTH, true) || undefined
}

const readPoint = (value: Value | undefined): Point | undefined => value?.point(X_RANGE, Y_RANGE)

function readList<T>(fields: Fields, name: string, max: number, read: (item: Fields) => T | undefined): T[] {
  return present((fields.optional(name)?.list(max) ?? []).map((item) => {
    const object = item.obj()
    return object && read(object)
  }))
}

function readDiagram(fields: Fields): Diagram | undefined {
  const players = fields.optional('players')?.obj()
  const playerA = readPoint(players?.optional('a'))
  const playerB = readPoint(players?.optional('b'))
  players?.done()
  const arrows = readList(fields, 'arrows', MAX_ARROWS, readArrow)
  const strokes = readList(fields, 'strokes', MAX_STROKES, readStrokeLabel)
  const markers = readList(fields, 'markers', MAX_MARKERS, readMarker)
  fields.done()
  if (!playerA && !playerB && arrows.length + strokes.length + markers.length === 0) return undefined
  return compacted<Diagram>({ playerA, playerB, arrows, strokes, markers })
}

function readArrow(fields: Fields): Arrow | undefined {
  const from = readPoint(fields.required('from'))
  const to = readPoint(fields.required('to'))
  const alsoValue = fields.optional('also')
  const also = present((alsoValue?.list(MAX_ALSO) ?? []).map((item) => item.int(BALL_NUMBER)))
  const n = (alsoValue ? fields.required('n') : fields.optional('n'))?.int(BALL_NUMBER)
  const hand = fields.optional('hand')?.enumValue(HANDS)
  const stroke = fields.optional('stroke')?.enumValue(STROKES)
  const spinValue = fields.optional('spin')
  const spin = spinValue?.enumList(SPINS) ?? []
  if (spin.includes('top') && spin.includes('back')) spinValue?.error('spin.conflict')
  const bend = fields.optional('bend')?.int(BEND) ?? 0
  const both = fields.optional('both')?.boolean() ?? false
  const times = fields.optional('times')?.int(TIMES) ?? 1
  fields.done()
  if (!from || !to) return undefined
  return compacted<Arrow>({ from, to, n, hand, stroke, spin, bend, both, times, also })
}

function readStrokeLabel(fields: Fields): StrokeLabel | undefined {
  const pos = readPoint(fields.required('pos'))
  const handValue = fields.optional('hand')
  const hand = handValue?.enumValue(HANDS)
  const stroke = (handValue ? fields.optional('stroke') : fields.required('stroke'))?.enumValue(STROKES)
  fields.done()
  return pos && (hand || stroke) ? compacted<StrokeLabel>({ pos, hand, stroke }) : undefined
}

function readMarker(fields: Fields): Marker | undefined {
  const pos = readPoint(fields.required('pos'))
  const label = fields.required('label')?.text(LABEL_LENGTH)
  fields.done()
  return pos && label !== undefined ? { pos, label } : undefined
}

/** A reference of a plan entry, which only a bundle resolves. */
interface Reference { value: Value; id: string }

export interface ReadPlan { plan: Plan | undefined; references: Reference[] }

export function readPlan(fields: Fields, fileName?: string): ReadPlan {
  const id = documentId(fields, fileName)
  const name = fields.required('name')?.text(NAME_LENGTH)
  const language = fields.optional('language')?.enumValue(LANGUAGES)
  const description = readDescription(fields)
  const entriesValue = fields.required('entries')
  const items = entriesValue?.list(MAX_ENTRIES)
  if (items?.length === 0) entriesValue?.error('array.empty')
  const references: Reference[] = []
  const entries = present((items ?? []).map((item, index) => {
    const object = item.obj()
    return object && readEntry(object, index === (items?.length ?? 0) - 1, references)
  }))
  fields.done()
  const plan = id !== undefined && name !== undefined && entries.length > 0
    ? compacted<Plan>({ kind: 'plan', id, name, language, description, entries })
    : undefined
  return { plan, references }
}

function readEntry(fields: Fields, isLast: boolean, references: Reference[]): PlanEntry | undefined {
  const exerciseValue = fields.required('exercise')
  const exercise = exerciseValue?.id()
  const duration = fields.optional('duration')?.duration()
  const playerSwitch = fields.optional('player_switch')?.boolean()
  const pauseValue = fields.optional('pause_after')
  const pauseAfter = pauseValue?.duration()
  if (isLast && pauseAfter !== undefined) pauseValue?.warning('plan.pause_after_last')
  fields.done()
  if (!exerciseValue || exercise === undefined) return undefined
  references.push({ value: exerciseValue, id: exercise })
  return compacted<PlanEntry>({ exercise, duration, playerSwitch, pauseAfter })
}

export function readBundle(fields: Fields): Bundle | undefined {
  const planFields = fields.required('plan')?.obj()
  const read = planFields && readPlan(planFields)
  const items = fields.required('exercises')?.list(MAX_EXERCISES)
  const ids = new Set<string>()
  const exercises: Exercise[] = []
  const unique: Reference[] = []
  for (const item of items ?? []) {
    const object = item.obj()
    if (!object) continue
    const exercise = readExercise(object)
    if (exercise) exercises.push(exercise)
    // The id counts for references even if other fields of this exercise are broken.
    const idValue = object.optional('id')
    const id = exercise?.id ?? idValue?.peekId()
    if (!idValue || id === undefined) continue
    if (ids.has(id)) {
      idValue.error('bundle.duplicate_id', { id })
    } else {
      ids.add(id)
      unique.push({ value: item, id })
    }
  }
  if (items && read) checkReferences(read.references, ids, unique)
  fields.done()
  return read?.plan && items ? { kind: 'bundle', plan: read.plan, exercises } : undefined
}

function checkReferences(references: Reference[], ids: Set<string>, exercises: Reference[]): void {
  for (const { value, id } of references) {
    if (!ids.has(id)) value.error('ref.unresolved', { id })
  }
  if (references.length === 0) return
  const used = new Set(references.map((reference) => reference.id))
  for (const { value, id } of exercises) {
    if (!used.has(id)) value.warning('bundle.unused_exercise', { id })
  }
}

export function readSchedule(fields: Fields): Schedule {
  const days: Schedule['days'] = {}
  const object = fields.optional('days')?.obj()
  if (object) {
    for (const day of WEEKDAYS) {
      const id = object.optional(day)?.id()
      if (id !== undefined) days[day] = id
    }
    // Keys that are not a weekday are errors, not merely unknown fields (SPEC 4.10).
    object.remaining((path, entry) =>
      object.issues.add('error', 'schedule.unknown_day', path, entry, { day: entry.name }))
  }
  fields.done()
  return { kind: 'schedule', days }
}
