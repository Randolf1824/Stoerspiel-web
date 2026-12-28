// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment jsdom
// SPEC 6.1, 6.2, 6.4: the screens on a real library in memory.
import 'fake-indexeddb/auto'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowRef } from 'vue'
import { createStoerspiel, provideApp, type App } from '../src/app/app'
import { NAVIGATOR } from '../src/app/navigation/page'
import type { Navigator, PageGuard } from '../src/app/navigation/navigator'
import ExerciseEditor from '../src/app/pages/ExerciseEditor.vue'
import Library from '../src/app/pages/Library.vue'
import PlanEditor from '../src/app/pages/PlanEditor.vue'
import PageHost from '../src/app/PageHost.vue'
import type { FileStore } from '../src/app/storage/fileStore'
import { openDatabase } from '../src/app/storage/idb'
import type { Exercise, Plan } from '../src/core/model'
import { setLocale } from '../src/i18n'

enableAutoUnmount(afterEach)

const exercise = (id: string, name: string): Exercise => ({
  kind: 'exercise', id, name, category: 'technique', duration: 60, playStyles: [], rubbers: [], playerSwitch: false,
})
const plan: Plan = { kind: 'plan', id: 'p', name: 'Plan', entries: [{ exercise: 'a' }, { exercise: 'b' }] }

let app: App
let guard: PageGuard | null
const closed = vi.fn()
const navigator = {
  state: shallowRef({ tab: 'library', pages: [{ key: 1 }] }),
  setGuard: (_: number, next: PageGuard | null) => (guard = next),
  close: (key: number, options?: object) => Promise.resolve(closed(key, options)),
  open: vi.fn(),
} as unknown as Navigator

async function until(check: () => boolean) {
  for (let i = 0; i < 200 && !check(); i++) await new Promise((resolve) => setTimeout(resolve, 5))
  await flushPromises()
  expect(check()).toBe(true)
}

beforeEach(async () => {
  closed.mockClear()
  guard = null
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false, addEventListener: () => {}, removeEventListener: () => {},
  }) as never
  globalThis.indexedDB = new IDBFactory()
  app = await createStoerspiel({ database: await openDatabase() })
  provideApp(app)
  const repository = app.library.repository
  await repository.create(exercise('a', 'Alpha'))
  await repository.create(exercise('b', 'Beta'))
  await repository.create(plan)
  setLocale('de')
})
afterEach(() => (document.body.innerHTML = ''))

const open = (component: object, params: object = {}) => mount(PageHost, {
  props: { component, params, pageKey: 1 },
  global: { provide: { [NAVIGATOR as symbol]: navigator } },
  attachTo: document.body,
})

describe('library', () => {
  it('lists exercises and plans, and shows a broken file which the search does not hide', async () => {
    const { store } = app.library.repository as unknown as { store: FileStore }
    await store.write('exercises', 'broken.json', new TextEncoder().encode('{'))
    await app.library.refresh()
    const page = open(Library)
    const rows = () => page.findAll('[data-panel="exercises"] [data-id]').map((row) => row.attributes('data-id'))
    expect(rows()).toEqual(['a', 'b'])
    expect(page.findAll('[data-panel="plans"] [data-id]')).toHaveLength(1)
    await page.find('[data-panel="exercises"] input[type="search"]').setValue('bet')
    expect(rows()).toEqual(['b'])
    expect(page.find('[data-panel="exercises"] [data-broken]').text()).toContain('broken.json')
  })
})

describe('library on the desktop (SPEC 11.5)', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes('1200px'), addEventListener: () => {}, removeEventListener: () => {},
    })) as never
  })

  it('has one search field beside the tabs, with the filter button for exercises only', async () => {
    const page = open(Library)
    await flushPromises()
    const search = page.findAll('input[type="search"]')
    expect(search).toHaveLength(1)
    expect(page.find('[data-panel] input[type="search"]').exists()).toBe(false)
    expect(page.find('button[aria-label="Filter"]').exists()).toBe(true)
    await search[0]!.setValue('bet')
    expect(page.findAll('[data-panel="exercises"] [data-id]').map((row) => row.attributes('data-id'))).toEqual(['b'])
    await page.find('#library-tab-plans').trigger('click')
    expect(page.find('button[aria-label="Filter"]').exists()).toBe(false)
    expect(page.findAll('input[type="search"]')).toHaveLength(1)
  })
})

describe('exercise editor', () => {
  it('keeps the file and the page while the input is refused', async () => {
    const page = open(ExerciseEditor)
    await until(() => page.find('[data-save]').exists())
    await page.find('input').setValue(' alpha ')
    await page.find('[data-save]').trigger('click')
    await flushPromises()
    expect(page.text()).toContain('Diesen Namen gibt es schon')
    expect(closed).not.toHaveBeenCalled()
    expect(app.library.exercises.value).toHaveLength(2)
  })

  it('holds "Back" back only with unsaved changes', async () => {
    const page = open(ExerciseEditor, { id: 'a' })
    await until(() => page.find('[data-save]').exists())
    expect(guard!.leave()).toBe(true)
    await page.find('input').setValue('Gamma')
    expect(guard!.leave()).toBe(false)
    expect(guard!.dirty!()).toBe(true)
  })

  it('renames the file with the name and closes', async () => {
    const page = open(ExerciseEditor, { id: 'a' })
    await until(() => page.find('[data-save]').exists())
    await page.find('input').setValue('Gamma')
    await page.find('[data-save]').trigger('click')
    await until(() => closed.mock.calls.length > 0)
    expect(closed).toHaveBeenCalledWith(1, { force: true })
    expect(app.library.plan('p')!.entries[0]!.exercise).toBe('gamma')
  })
})

describe('plan editor', () => {
  it('follows an exercise renamed over it and keeps its own unsaved changes', async () => {
    const page = open(PlanEditor, { id: 'p' })
    await until(() => page.findAll('[data-entry]').length === 2)
    await page.findAll('[data-delete]')[1]!.trigger('click')
    const alpha = app.library.exercise('a')!
    await app.library.saveExercise({ ...alpha, name: 'Gamma' }, alpha)
    await flushPromises()
    expect(page.find('[data-entry]').text()).toContain('Gamma')
    expect(page.findAll('[data-entry]')).toHaveLength(1)
    await page.find('[data-save]').trigger('click')
    await until(() => closed.mock.calls.length > 0)
    expect(app.library.plan('p')!.entries).toEqual([{ exercise: 'gamma' }])
  })

  it('moves an entry with the arrow keys', async () => {
    const page = open(PlanEditor, { id: 'p' })
    await until(() => page.findAll('[data-entry]').length === 2)
    await page.find('[data-handle]').trigger('keydown', { key: 'ArrowDown' })
    expect(page.findAll('[data-entry]').map((e) => e.find('.wrap-break-word').text())).toEqual(['Beta', 'Alpha'])
    expect(guard!.dirty!()).toBe(true)
  })
})
