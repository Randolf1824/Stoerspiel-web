// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 6.2 and 6.4: the editors.
import { describe, expect, it } from 'vitest'
import { stepDuration, typingError } from '@/core/editing/durationStepper'
import { copyExerciseForm, emptyExerciseForm, exerciseFormOf, stepFormDuration, validateExercise }
  from '@/core/editing/exerciseForm'
import { addEntry, emptyPlanForm, ignoredPause, moveEntry, removeEntry, stepEntryDuration, stepPause, typePause,
  validatePlan, withDuration, withPauseAfter } from '@/core/editing/planForm'
import type { Exercise } from '@/core/model'

const form = { ...emptyExerciseForm(), id: 'a', name: ' A ', category: 'warmup' as const, duration: '1:30' }

describe('duration stepper', () => {
  it('steps within 0:30 and 60:00', () => {
    expect([stepDuration(300, 30), stepDuration(45, -30), stepDuration(3590, 30)]).toEqual([330, 30, 3600])
    expect([stepDuration(10, 30), stepDuration(10, -30), stepDuration(undefined, -30)]).toEqual([30, 10, 270])
  })

  it('tells syntax from range', () => {
    expect(typingError('1m30s')).toBeNull()
    expect(typingError('abc')).toBe('duration.syntax')
    expect(typingError('61:00')).toBe('duration.out_of_range')
    expect(typingError(`${'9'.repeat(30)}:00`)).toBe('duration.out_of_range')
  })
})

describe('exercise form', () => {
  it('makes an exercise with trimmed texts and ordered lists', () => {
    const result = validateExercise({
      ...form, playStyles: ['allrounder', 'attacker'], description: '  ', playerSwitch: true,
    })
    expect(result).toEqual({
      ok: true,
      exercise: {
        kind: 'exercise', id: 'a', name: 'A', category: 'warmup', duration: 90,
        playStyles: ['attacker', 'allrounder'], rubbers: [], playerSwitch: true,
      },
    })
    if (result.ok) expect(exerciseFormOf(result.exercise)).toMatchObject({ duration: '1m30s', name: 'A' })
  })

  it('reports every field', () => {
    const result = validateExercise(
      { ...form, id: 'A!', name: '', category: null, duration: '2s' }, new Set(), new Set(),
    )
    expect(!result.ok && result.errors.map((e) => `${e.field}:${e.code}`)).toEqual([
      'id:id.invalid', 'name:string.length', 'category:schema.missing_field', 'duration:duration.out_of_range',
    ])
  })

  it('reports a taken name instead of the taken id', () => {
    const codes = (ids: string[], names: string[]) => {
      const r = validateExercise(form, new Set(ids), new Set(names))
      return r.ok ? [] : r.errors.map((e) => e.code)
    }
    expect(codes(['a'], [])).toEqual(['id.taken'])
    expect(codes(['a'], ['a'])).toEqual(['name.taken'])
  })

  it('copies with a free name and id', () => {
    const copy = copyExerciseForm(form, '(Kopie)', new Set(['a-kopie']), new Set(['a (kopie)']))
    expect(copy).toMatchObject({ name: 'A (Kopie 2)', id: 'a-kopie-2' })
  })

  it('reads the clock notation and rejects what is no time', () => {
    for (const [text, seconds] of [['1:30', 90], ['05:00', 300], ['90s', 90], ['60m', 3600], ['5s', 5]] as const) {
      const r = validateExercise({ ...form, duration: ` ${text} ` })
      expect(r.ok && r.exercise.duration, text).toBe(seconds)
    }
    for (const text of ['', 'abc', '1:60', '1:5', '5 m', '-5s', '1.5m', '1:30:00']) {
      const r = validateExercise({ ...form, duration: text })
      expect(!r.ok && r.errors.map((e) => e.code), text).toEqual(['duration.syntax'])
    }
  })

  it('checks texts like a file', () => {
    const codes = (change: Partial<typeof form> | { description: string }) => {
      const r = validateExercise({ ...form, ...change })
      return r.ok ? [] : r.errors.map((e) => `${e.field}:${e.code}`)
    }
    expect(codes({ name: '   ' })).toEqual(['name:string.length'])
    expect(codes({ name: 'x'.repeat(81) })).toEqual(['name:string.length'])
    expect(codes({ name: '🏓'.repeat(80) })).toEqual([])
    expect(codes({ name: 'a\nb' })).toEqual(['name:security.control_char'])
    expect(codes({ name: 'a\u{202e}b' })).toEqual(['name:security.bidi_char'])
    expect(codes({ description: 'a\tb\nc' })).toEqual([])
    expect(codes({ description: 'x'.repeat(2001) })).toEqual(['description:string.length'])
  })

  it('refuses a diagram that makes the file too large', () => {
    const arrow = {
      from: { x: -40, y: -150 }, to: { x: 50, y: 90 }, n: 1, spin: [], bend: 0, both: false, times: 1, also: [],
    }
    const diagram = { arrows: Array.from({ length: 2000 }, () => arrow), strokes: [], markers: [] }
    const r = validateExercise({ ...form, diagram })
    expect(!r.ok && r.errors).toEqual([{ field: 'file', code: 'security.too_large', args: { limit: '65536' } }])
  })

  it('shortens a long name, not the suffix of a copy', () => {
    const copy = copyExerciseForm({ ...form, name: '😀'.repeat(80) }, '(Copy)', new Set())
    expect(copy.name).toBe(`${'😀'.repeat(73)} (Copy)`)
    expect(validateExercise(copy).ok).toBe(true)
  })

  it('steps the typed duration', () => {
    expect(stepFormDuration(form, 30).duration).toBe('2m')
    expect(stepFormDuration({ ...form, duration: 'x' }, -30).duration).toBe('4m30s')
  })
})

describe('plan form', () => {
  const exercise: Exercise = {
    kind: 'exercise', id: 'a', name: 'A', category: 'warmup', duration: 60, playStyles: [], rubbers: [],
    playerSwitch: false,
  }
  const exercises = new Map([['a', exercise]])
  const two = addEntry(addEntry({ ...emptyPlanForm(), id: 'p', name: 'P' }, 'a'), 'b')

  it('moves and removes entries and ignores wrong indexes', () => {
    expect(moveEntry(two, 0, 1).entries.map((e) => e.exercise)).toEqual(['b', 'a'])
    expect(removeEntry(two, 0).entries.map((e) => e.exercise)).toEqual(['b'])
    expect(removeEntry(two, 5)).toBe(two)
    expect(moveEntry(two, 0, 2)).toBe(two)
  })

  it('does not store what equals the exercise', () => {
    expect(withDuration(two, 0, 60, exercises).entries[0]).toStrictEqual({ exercise: 'a' })
    expect(stepEntryDuration(two, 0, 30, exercises).entries[0]).toEqual({ exercise: 'a', duration: 90 })
  })

  it('steps and types the pause', () => {
    const on = stepPause(two, 0, 30)
    expect(on.entries[0]!.pauseAfter).toBe(30)
    expect(stepPause(on, 0, -30).entries[0]).toStrictEqual({ exercise: 'a' })
    expect(typePause(on, 0, '0')!.entries[0]).toStrictEqual({ exercise: 'a' })
    expect(typePause(two, 0, 'x')).toBeNull()
    expect(ignoredPause(withPauseAfter(two, 1, 30))).toBe(1)
  })

  it('names the entry and the code of a problem', () => {
    const errors = (f: typeof two) => {
      const r = validatePlan(f)
      return r.ok ? [] : r.errors
    }
    expect(errors(withPauseAfter(two, 1, 3))).toMatchObject([
      { field: 'entries', code: 'duration.out_of_range', entry: 1 },
    ])
    expect(errors({ ...two, entries: [] })).toMatchObject([{ field: 'entries', code: 'array.empty' }])
    expect(errors({ ...two, description: 'x'.repeat(2001) })).toMatchObject([{ field: 'description' }])
    expect(errors({ ...two, name: '   ' })).toMatchObject([{ field: 'name', code: 'string.length' }])
    const many = errors({ ...two, entries: Array.from({ length: 101 }, () => ({ exercise: 'a' })) })
    expect(many[0]!.args).toHaveProperty('limit')
  })

  it('steps the pause from short and long values', () => {
    const pause = (seconds: number, step: number) =>
      stepPause(withPauseAfter(two, 0, seconds), 0, step).entries[0]!.pauseAfter
    expect([pause(10, 30), pause(10, -30), pause(300, 30), pause(3600, 30)]).toEqual([30, undefined, 330, 3600])
  })

  it('validates like a file', () => {
    const valid = validatePlan(two)
    expect(valid.ok && valid.plan).toEqual({ kind: 'plan', id: 'p', name: 'P', entries: two.entries })
    const empty = validatePlan({ ...two, entries: [] })
    expect(!empty.ok && empty.errors[0]!.field).toBe('entries')
    const many = validatePlan({ ...two, entries: Array.from({ length: 101 }, () => ({ exercise: 'a' })) })
    expect(!many.ok && many.errors[0]).toMatchObject({ field: 'entries', code: 'security.too_many' })
  })
})
