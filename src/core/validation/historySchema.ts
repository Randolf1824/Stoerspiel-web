// SPDX-License-Identifier: GPL-3.0-or-later
// The training log of SPEC 5.3, read in the same way as the documents in schemas.ts.
import type { History, HistoryEntry, HistoryExercise } from '../model'
import { compacted, type Fields, type Value } from './reading'
import { NAME_LENGTH, NOTE_LENGTH, PARTNER_LENGTH } from './textRules'

const MAX_TRAININGS = 10_000
const MAX_TRAINING_EXERCISES = 100

function readObjects<T>(items: Value[], read: (fields: Fields) => T | undefined): T[] {
  const result: T[] = []
  for (const item of items) {
    const object = item.obj()
    const value = object && read(object)
    if (value !== undefined) result.push(value)
  }
  return result
}

export function readHistory(fields: Fields): History | undefined {
  const exportedAt = fields.required('exported_at')?.timestamp()
  const items = fields.required('entries')?.listWithin(MAX_TRAININGS)
  const uuids = new Set<string>()
  const entries = readObjects(items ?? [], (object) => readTraining(object, uuids))
  fields.done()
  return exportedAt !== undefined && items ? { kind: 'history', exportedAt, entries } : undefined
}

/** `uuids` holds those of the entries before this one. */
function readTraining(fields: Fields, uuids: Set<string>): HistoryEntry | undefined {
  const uuidValue = fields.required('uuid')
  const uuid = uuidValue?.uuid()
  if (uuid !== undefined) {
    if (uuids.has(uuid)) uuidValue?.error('history.duplicate_uuid', { uuid })
    uuids.add(uuid)
  }
  const startedAt = fields.required('started_at')?.timestamp()
  const planId = fields.required('plan_id')?.id()
  const planName = fields.required('plan_name')?.text(NAME_LENGTH)
  const totalDuration = fields.required('total_duration')?.duration('history')
  const aborted = fields.required('aborted')?.boolean()
  const partner = fields.optional('partner')?.text(PARTNER_LENGTH) || undefined
  const note = fields.optional('note')?.text(NOTE_LENGTH, true) || undefined
  const exercisesValue = fields.required('exercises')
  const items = exercisesValue?.listWithin(MAX_TRAINING_EXERCISES)
  if (items?.length === 0) exercisesValue?.error('array.empty')
  const exercises = readObjects(items ?? [], readTrainedExercise)
  fields.done()
  if (uuid === undefined || startedAt === undefined || planId === undefined || planName === undefined) return undefined
  if (totalDuration === undefined || aborted === undefined || exercises.length === 0) return undefined
  return compacted<HistoryEntry>({
    uuid, startedAt, planId, planName, totalDuration, aborted, partner, note, exercises,
  })
}

function readTrainedExercise(fields: Fields): HistoryExercise | undefined {
  const id = fields.required('id')?.id()
  const name = fields.required('name')?.text(NAME_LENGTH)
  const active = fields.required('active')?.duration('history')
  const skipped = fields.required('skipped')?.boolean()
  fields.done()
  if (id === undefined || name === undefined || active === undefined || skipped === undefined) return undefined
  return { id, name, active, skipped }
}
