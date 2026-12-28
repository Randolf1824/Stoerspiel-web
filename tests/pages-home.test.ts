// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 6.0, 6.8, 6.5 (sounds), 6.10, 11.2: the logic of the home screens.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { shallowRef, watch } from 'vue'
import { LeftHandedStore } from '../src/app/leftHanded'
import { LibraryRepository } from '../src/app/library/repository'
import { LibraryService } from '../src/app/library/service'
import { memoryKeyValue } from '../src/app/storage/idb'
import { MemoryFileStore } from '../src/app/storage/memory'
import type { Library, LibraryState } from '../src/app/library/library'
import { LICENCES } from '../src/app/pages/home/licences'
import { currentPlanId, previewModel } from '../src/app/pages/home/preview'
import { createScheduleForm, savedDayRows } from '../src/app/pages/home/schedule'
import { startedLabel, todayModel } from '../src/app/pages/home/today'
import { ToneScheduler } from '../src/app/training/tones'
import type { Exercise, Plan, Schedule } from '../src/core/model'

const exercise = (id: string, duration = 60, playerSwitch = false): Exercise => ({
  kind: 'exercise', id, name: id.toUpperCase(), category: 'technique', duration, playStyles: [], rubbers: [],
  playerSwitch,
})
const plan = (id: string, name: string, ...entries: Plan['entries']): Plan => ({ kind: 'plan', id, name, entries })
const file = <T>(document: T, fileName: string) =>
  ({ fileName, lastModified: 0, status: 'valid' as const, document, warnings: [] })
const library = (plans: Plan[], schedule: Library['schedule'] = null): Library => ({
  exercises: [file(exercise('a'), 'a.json'), file(exercise('b', 90, true), 'b.json')],
  plans: plans.map((p) => file(p, `${p.id}.json`)),
  schedule,
})
const week = (days: Schedule['days']) => file<Schedule>({ kind: 'schedule', days }, 'schedule.json')
const ready = (l: Library): LibraryState => ({ status: 'ready', library: l })
/** a Monday */
const monday = new Date(2026, 11, 28)

describe('today', () => {
  const plans = [plan('z', 'Zulu', { exercise: 'a' }), plan('m', 'Mike', { exercise: 'b' })]
  const model = (l: Library) => todayModel(ready(l), monday, 5, 'en')

  it('shows the plan that is due and the others, by name', () => {
    const result = model(library([...plans, plan('c', 'Alpha', { exercise: 'a' })], week({ mon: 'z' })))
    expect(result.status).toBe('ready')
    expect(result.due).toEqual({ id: 'z', name: 'Zulu', entries: 1, total: '01:05', exercises: ['A'] })
    expect(result.plans.map((p) => [p.name, p.total])).toEqual([['Alpha', '01:05'], ['Mike', '03:05']])
  })

  it('offers only startable plans and says why the due one is missing', () => {
    const broken = plan('x', 'Xray', { exercise: 'gone' })
    const result = model(library([...plans, broken], week({ mon: 'x' })))
    expect(result.due).toBeUndefined()
    expect(result.notice).toEqual({ type: 'planNotStartable', name: 'Xray' })
    expect(result.plans.map((p) => p.name)).toEqual(['Mike', 'Zulu'])
    expect(model(library(plans, week({ mon: 'nope' }))).notice).toEqual({ type: 'planMissing', id: 'nope' })
  })

  it('announces an invalid schedule even without plans', () => {
    const invalid = { fileName: 'schedule.json', lastModified: 0, status: 'invalid' as const, issues: [] }
    expect(model(library([], invalid))).toMatchObject({ status: 'noPlans', notice: { type: 'scheduleInvalid' } })
    expect(model(library([])).notice).toBeUndefined()
  })

  it('writes the start of an interrupted training in its own offset', () => {
    expect(startedLabel('2026-12-17T23:05:00+11:00', 'de')).toContain('17. Dez.')
    expect(startedLabel('2026-12-17T23:05:00+11:00', 'de')).toContain('23:05')
    expect(startedLabel('2026-12-17T23:05:00+11:00', 'en')).toContain('23:05')
  })
})

describe('plan preview', () => {
  const exercises = new Map([['a', exercise('a')], ['b', exercise('b', 90, true)]])

  it('lists entries with both players and no pause after the last one', () => {
    const result = previewModel(
      plan('p', 'P', { exercise: 'b', pauseAfter: 30 }, { exercise: 'a', duration: 20, pauseAfter: 10 }),
      exercises, 5,
    )
    expect(result).toMatchObject({ total: '04:00', complete: true, pauses: 1 })
    expect(result.rows).toEqual([
      { number: 1, title: 'B', duration: '03:00', switch: true, pause: '00:30' },
      { number: 2, title: 'A', duration: '00:20', switch: false, pause: undefined },
    ])
  })

  it('splits the total into practice, pauses and countdown, and the practice by category (SPEC 11.5)', () => {
    const warmup: Exercise = { ...exercise('w', 300), category: 'warmup' }
    const result = previewModel(
      plan('p', 'P', { exercise: 'b', pauseAfter: 30 }, { exercise: 'w' }, { exercise: 'gone', pauseAfter: 10 }),
      new Map([...exercises, ['w', warmup]]), 5,
    )
    expect(result.parts).toEqual({ practice: '08:00', pauses: '00:30', countdown: '00:10' })
    expect(result.categories).toEqual([
      { category: 'warmup', duration: '05:00', share: 0.625 },
      { category: 'technique', duration: '03:00', share: 0.375 },
    ])
    expect(previewModel(plan('p', 'P', { exercise: 'a' }), exercises, null).parts.countdown).toBeUndefined()
  })

  it('shows a missing exercise by its id', () => {
    const result = previewModel(plan('p', 'P', { exercise: 'gone' }), exercises, null)
    expect(result.complete).toBe(false)
    expect(result.rows[0]).toMatchObject({ title: 'gone', duration: undefined })
  })

  it('follows renames made since the page was opened only', () => {
    const renames = [{ kind: 'plan' as const, from: 'p', to: 'old' }, { kind: 'plan' as const, from: 'p', to: 'q' }]
    expect(currentPlanId('p', renames, 1)).toBe('q')
    expect(currentPlanId('p', renames, 2)).toBe('p')
  })
})

describe('renaming the previewed plan', () => {
  it('knows the new id as soon as the library shows it', async () => {
    const service = new LibraryService(
      new LibraryRepository(new MemoryFileStore()), new LeftHandedStore(memoryKeyValue()))
    await service.refresh()
    await service.saveExercise(exercise('a'), null)
    const original = plan('p', 'P', { exercise: 'a' })
    await service.savePlan(original, null, new Map())
    const since = service.repository.renames.length
    const found: (string | undefined)[] = []
    watch(service.plans, (plans) => {
      const id = currentPlanId('p', service.repository.renames, since)
      found.push(plans.find((candidate) => candidate.id === id)?.name)
    }, { flush: 'sync' })
    await service.savePlan({ ...original, id: 'q', name: 'Q' }, original, new Map())
    expect(found.length).toBeGreaterThan(0)
    expect(found).not.toContain(undefined)
    expect(found.at(-1)).toBe('Q')
  })
})

describe('saved week beside today (SPEC 11.5)', () => {
  it('follows the folder: changed days, renamed and deleted plans', () => {
    const before = library([plan('p', 'P', { exercise: 'a' })], week({ mon: 'p' }))
    expect(savedDayRows(before)[0]).toMatchObject({ day: 'mon', planName: 'P' })
    expect(savedDayRows(library([plan('p', 'New', { exercise: 'a' })], week({ tue: 'p' }))).slice(0, 2))
      .toMatchObject([{ day: 'mon' }, { day: 'tue', planName: 'New' }])
    expect(savedDayRows(library([], week({ mon: 'p' })))[0]).toMatchObject({ planName: 'p', problem: 'missing' })
    expect(savedDayRows(null)).toHaveLength(7)
  })
})

describe('schedule editor', () => {
  const setup = (schedule: Library['schedule'], results: ('saved' | 'refused' | 'failed')[] = ['saved']) => {
    const source = shallowRef<Library | null>(library([plan('p', 'P', { exercise: 'a' })], schedule))
    const saved: [Schedule, boolean][] = []
    const form = createScheduleForm(source, async (s, replace) => {
      saved.push([s, replace])
      return results.shift() ?? 'saved'
    })
    return { form, saved, source }
  }

  it('keeps the choices when the folder is read again and saves them', async () => {
    const { form, saved, source } = setup(week({ mon: 'p', tue: 'gone' }))
    expect(form.dirty.value).toBe(false)
    expect(form.days.value[1]).toMatchObject({ planId: 'gone', planName: 'gone', problem: 'missing' })
    form.choose('tue', null)
    form.choose('sun', 'p')
    source.value = library([], week({}))
    expect(form.dirty.value).toBe(true)
    expect(await form.save(false)).toBe(true)
    expect(saved).toEqual([[{ kind: 'schedule', days: { mon: 'p', sun: 'p' } }, false]])
  })

  it('is not dirty after choosing what was there', () => {
    const { form } = setup(week({ mon: 'p' }))
    form.choose('mon', 'p')
    expect(form.dirty.value).toBe(false)
  })

  it('asks before it replaces a file it cannot read', async () => {
    const invalid = { fileName: 'schedule.json', lastModified: 0, status: 'invalid' as const, issues: [] }
    const { form, saved } = setup(invalid)
    expect(await form.save(false)).toBe(false)
    expect(form.replaceAsked.value).toBe(true)
    expect(saved).toEqual([])
    expect(await form.save(true)).toBe(true)
    expect(saved[0]![1]).toBe(true)
  })

  it('asks again if the file became unreadable, and reports a failure', async () => {
    const { form } = setup(week({}), ['refused', 'failed'])
    expect(await form.save(false)).toBe(false)
    expect([form.invalidFile.value, form.replaceAsked.value]).toEqual([true, true])
    expect(await form.save(true)).toBe(false)
    expect(form.saveFailed.value).toBe(true)
  })

  it('saves only once at a time', async () => {
    const { form, saved } = setup(week({}))
    await Promise.all([form.save(false), form.save(false)])
    expect(saved).toHaveLength(1)
  })
})

describe('sounds', () => {
  it('cuts off the preview before the next one', () => {
    const cancelled: number[] = []
    let started = 0
    const output = {
      unlock: () => undefined,
      time: () => 0,
      start: () => {
        const n = ++started
        return () => void cancelled.push(n)
      },
    }
    const audio = new ToneScheduler(output, () => 0)
    audio.preview('start', 'bell')
    audio.preview('start', 'horn')
    expect(cancelled).toEqual([1])
  })
})

describe('licences', () => {
  it('has an entry with a text for everything the web app ships', async () => {
    const { dependencies } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      dependencies: Record<string, string>
    }
    const listed = LICENCES.flatMap((entry) => entry.packages)
    expect(listed).toEqual(expect.arrayContaining([...Object.keys(dependencies), 'tailwindcss']))
    expect(LICENCES.map((e) => e.name)).toEqual(expect.arrayContaining(['Störspiel', 'JSONTestSuite']))
    for (const entry of LICENCES) expect((await entry.text()).length, entry.name).toBeGreaterThan(500)
  })
})
