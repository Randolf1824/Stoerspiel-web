// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 6.0 to 6.2: ids, names, totals, search and what is due today.
import { describe, expect, it } from 'vitest'
import { isValidId } from '@/core/ids'
import { clockTime, NO_FILTER, planTotal, queryExercises, queryPlans } from '@/core/library/library'
import type { ExerciseFilter, Listed, LibrarySort } from '@/core/library/library'
import type { Exercise, Plan } from '@/core/model'
import { resolveToday, weekdayOf } from '@/core/schedule/schedule'
import { nameKey, numberedName } from '@/core/slug/names'
import { slugOf, uniqueSlug } from '@/core/slug/slug'

const ex = (name: string, extra: Partial<Exercise> = {}): Exercise => ({
  kind: 'exercise', id: 'x', name, category: 'technique', duration: 60, playStyles: [], rubbers: [],
  playerSwitch: false, ...extra,
})
const plan = (id: string, name: string, ...ids: string[]): Plan =>
  ({ kind: 'plan', id, name, entries: ids.map((exercise) => ({ exercise })) })

describe('slugs', () => {
  it('spells out letters and joins words', () => {
    expect(slugOf('Aufschlag/Rückschlag')).toBe('aufschlag-rueckschlag')
    expect(slugOf('GROẞE Übung')).toBe('grosse-uebung')
    expect(slugOf('Łódź æø')).toBe('lodz-aeo')
    expect(slugOf('  --Vorhand (3:1)!!  ')).toBe('vorhand-3-1')
    expect(slugOf('日本語')).toBe('untitled')
  })

  it('stays within 64 characters and unique', () => {
    expect(slugOf(`${'a'.repeat(63)} b`)).toBe('a'.repeat(63))
    expect(uniqueSlug('Falkenberg', new Set(['falkenberg', 'falkenberg-3']))).toBe('falkenberg-2')
    const full = 'x'.repeat(64)
    const next = uniqueSlug(full, new Set([full]))
    expect(next).toHaveLength(64)
    expect(isValidId(next)).toBe(true)
  })

  it('numbers taken names and shortens the name, not the number', () => {
    expect(nameKey('  falkenBERG ')).toBe('falkenberg')
    expect(numberedName('Falkenberg', new Set(['falkenberg', 'falkenberg (2)']))).toBe('Falkenberg (3)')
    const long = '😀'.repeat(80)
    expect(numberedName(long, new Set([nameKey(long)]))).toBe(`${'😀'.repeat(76)} (2)`)
  })
})

describe('library', () => {
  const listed = <T>(item: T, fileName: string, lastModified = 0): Listed<T> => ({ item, fileName, lastModified })
  const items = [
    listed(ex('Zug', { category: 'warmup' }), 'z', 1),
    listed(ex('Übung', { category: 'serve_return', playStyles: ['attacker'] }), 'u', 3),
    listed(ex('block', { category: 'footwork', rubbers: ['long_pips'] }), 'b', 2),
  ]
  const names = (filter: Partial<ExerciseFilter> = {}, sort: LibrarySort = 'name') =>
    queryExercises(items, { ...NO_FILTER, ...filter }, sort, 'de').map((l) => l.item.name)

  it('sorts and filters', () => {
    expect(names()).toEqual(['block', 'Übung', 'Zug'])
    expect(names({}, 'category')).toEqual(['Zug', 'block', 'Übung'])
    expect(names({}, 'modified')).toEqual(['Übung', 'block', 'Zug'])
    expect(names({ query: 'BL' })).toEqual(['block'])
    // An exercise without values suits everybody.
    expect(names({ playStyles: ['defender'], rubbers: ['anti'] })).toEqual(['Zug'])
  })

  it('sorts plans by name for the category order', () => {
    const plans = [listed(plan('a', 'B'), 'b', 1), listed(plan('b', 'A'), 'a', 0)]
    expect(queryPlans(plans, '', 'category', 'de').map((l) => l.item.name)).toEqual(['A', 'B'])
  })

  it('adds up a plan and marks a missing exercise', () => {
    const exercises = new Map([['b', ex('b', { duration: 300 })], ['c', ex('c', { duration: 120 })]])
    const entries = [{ exercise: 'b', pauseAfter: 30 }, { exercise: 'gone', pauseAfter: 30 }, { exercise: 'c' }]
    expect(planTotal(entries, exercises, 5)).toEqual({ duration: 490, complete: false })
    expect(planTotal([{ exercise: 'b', playerSwitch: true, pauseAfter: 60 }], exercises, null).duration).toBe(600)
    expect(clockTime(7200)).toBe('120:00')
  })
})

describe('today', () => {
  const tuesday = new Date(2026, 11, 22)
  const exercises = new Map([['a', ex('a')]])
  const basics = plan('basics', 'Basics', 'a')
  const serve = plan('serve', 'Serve', 'a')
  const broken = plan('broken', 'Broken', 'gone')
  const all = [basics, serve, broken]
  const resolve = (id: string | null, plans = all, invalid = false) =>
    resolveToday(tuesday, id ? { kind: 'schedule', days: { tue: id } } : null, invalid, plans, exercises)

  it('follows SPEC 6.0', () => {
    expect(weekdayOf(tuesday)).toBe('tue')
    expect(weekdayOf(new Date(2026, 11, 27))).toBe('sun')
    expect(resolve('basics')).toEqual({ type: 'due', plan: basics, others: [serve] })
    expect(resolve(null)).toEqual({ type: 'choose', plans: [basics, serve] })
    expect(resolve('deleted')).toMatchObject({ hint: { type: 'planMissing', id: 'deleted' } })
    expect(resolve('broken')).toMatchObject({ hint: { type: 'planNotStartable', name: 'Broken' } })
    expect(resolve(null, all, true)).toMatchObject({ hint: { type: 'scheduleInvalid' } })
    expect(resolve('basics', [])).toEqual({ type: 'noPlans' })
  })
})
