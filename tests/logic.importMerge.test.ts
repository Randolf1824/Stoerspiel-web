// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 6.6, import conflicts.
import { describe, expect, it } from 'vitest'
import { itemKey, mergeImport } from '@/core/importing/importMerge'
import type { LocalLibrary, MergeOptions, Resolution } from '@/core/importing/importMerge'
import type { Exercise, Plan } from '@/core/model'

const ex = (id: string, name = id, duration = 60): Exercise => ({
  kind: 'exercise', id, name, category: 'technique', duration, playStyles: [], rubbers: [], playerSwitch: false,
})
const plan = (ids: string[], id = 'abend', name = 'Abend'): Plan =>
  ({ kind: 'plan', id, name, entries: ids.map((exercise) => ({ exercise })) })
const local = (exercises: [string, Exercise | null][] = [], plans: [string, Plan | null][] = []): LocalLibrary =>
  ({ exercises: new Map(exercises), plans: new Map(plans) })
const a = ex('a')
const changed = ex('a', 'Anders')
const key = itemKey('exercise', 'a')
const planKey = itemKey('plan', 'abend')
const merge = (
  where = local(),
  options: MergeOptions = {},
  exercises: Exercise[] = [a],
  plans: Plan[] = [plan(['a'])],
) => mergeImport(exercises, plans, where, options)
const item = (result: ReturnType<typeof merge>, k: string) => result.items.find((i) => i.key === k)!
const choose = (k: string, resolution: Resolution) => ({ choices: new Map([[k, resolution]]) })

describe('mergeImport', () => {
  it('writes what is new', () => {
    expect(merge()).toMatchObject({ exercises: [a], plans: [plan(['a'])] })
    expect(item(merge(), key)).toMatchObject({ state: 'new', options: [], resolution: null, targetId: 'a' })
  })

  it('does not write identical content', () => {
    const result = merge(local([['a', a]], [['abend', plan(['a'])]]))
    expect(result.items.map((i) => i.state)).toEqual(['identical', 'identical'])
    expect(result.exercises).toEqual([])
    expect(result.plans).toEqual([])
  })

  it('keeps both unless chosen otherwise and adjusts the plan', () => {
    const result = merge(local([['a', changed]]))
    expect(item(result, key)).toMatchObject({ options: ['keepBoth', 'overwrite', 'skip'], resolution: 'keepBoth' })
    expect(result.exercises).toEqual([ex('a-2', 'a')])
    expect(result.plans).toEqual([plan(['a-2'])])
  })

  it('overwrites or skips on request', () => {
    expect(merge(local([['a', changed]]), choose(key, 'overwrite')).exercises).toEqual([a])
    const skipped = merge(local([['a', changed]]), choose(key, 'skip'))
    expect(skipped.exercises).toEqual([])
    expect(skipped.plans).toEqual([plan(['a'])])
  })

  it('finds an id that is free locally and in the import', () => {
    const result = merge(local([['a', changed], ['a-3', null]]), {}, [a, ex('a-2')], [plan(['a', 'a-2', 'a'])])
    expect(result.exercises.map((e) => e.id)).toEqual(['a-4', 'a-2'])
    expect(result.plans[0]!.entries.map((e) => e.exercise)).toEqual(['a-4', 'a-2', 'a-4'])
  })

  it('never replaces an unreadable file', () => {
    const result = merge(local([['a', null]]), choose(key, 'overwrite'))
    expect(item(result, key).options).toEqual(['keepBoth'])
    expect(result.exercises.map((e) => e.id)).toEqual(['a-2'])
  })

  it('cannot skip a plan and compares it after its references changed', () => {
    const conflicting = local([['a', a]], [['abend', plan(['a', 'a'])]])
    const kept = merge(conflicting, choose(planKey, 'skip'))
    expect(item(kept, planKey)).toMatchObject({ options: ['keepBoth', 'overwrite'], targetId: 'abend-2' })
    const moved = merge(local([['a', changed]], [['abend', plan(['a'])]]))
    expect(item(moved, planKey).state).toBe('conflict')
    expect(moved.plans).toEqual([plan(['a-2'], 'abend-2', 'Abend (2)')])
  })

  it('numbers taken names', () => {
    const result = merge(
      local([['x', ex('x', 'Block')]], [['y', plan(['x'], 'y')]]),
      {},
      [ex('a', 'block'), ex('b', 'Block')],
      [plan(['a', 'b'])],
    )
    expect(result.exercises.map((e) => e.name)).toEqual(['block (2)', 'Block (3)'])
    expect(result.plans[0]!.name).toBe('Abend (2)')
  })

  it('ignores a number added by an earlier import', () => {
    expect(item(merge(local([['a', ex('a', 'a (2)')]]), {}, [a], []), key).state).toBe('identical')
  })

  it('never overwrites for the starter set', () => {
    const result = merge(local([['a', changed]], [['abend', plan(['a', 'a'])]]), {
      allowOverwrite: false, ...choose(key, 'overwrite'),
    })
    expect(item(result, key).options).toEqual(['keepBoth', 'skip'])
    expect(item(result, planKey).options).toEqual(['keepBoth'])
  })
})
