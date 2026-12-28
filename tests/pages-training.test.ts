// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment jsdom
// The screens of the training and of the log (SPEC 5.2, 6.5, 6.7, 11.3).
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, shallowRef } from 'vue'
import { provideApp, type App } from '../src/app/app'
import { factsOf, formatStart, suggestionsFor, wholeSeconds } from '../src/app/pages/training/format'
import { farTimeSize, timerSize } from '../src/app/pages/training/runLayout'
import Result from '../src/app/pages/Result.vue'
import BackupSheet from '../src/app/pages/BackupSheet.vue'
import Log from '../src/app/pages/Log.vue'
import LogEntry from '../src/app/pages/LogEntry.vue'
import { NAVIGATOR, PAGE } from '../src/app/navigation/page'
import Run from '../src/app/pages/Run.vue'
import type { HistoryEntry } from '../src/core/model'
import type { RunView } from '../src/core/run/runState'
import { setLocale } from '../src/i18n'
import { closeTopOverlay, registerOverlay } from '../src/ui/overlays'
import { createMemoryHistory, createRouter } from 'vue-router'
import { Navigator } from '../src/app/navigation/navigator'

enableAutoUnmount(afterEach)
beforeEach(() => setLocale('en'))
afterEach(() => {
  document.body.innerHTML = ''
  sessionStorage.clear()
})

const entry: HistoryEntry = {
  uuid: '3f1c2a9e-7b4d-4e21-9c0a-1d2e3f4a5b6c',
  startedAt: '2026-10-21T23:30:00-11:00',
  planId: 'p',
  planName: 'Plan',
  totalDuration: 800,
  aborted: false,
  exercises: [
    { id: 'a', name: 'A', active: 600, skipped: false },
    { id: 'b', name: 'B', active: 200, skipped: true },
    { id: 'c', name: 'C', active: 0, skipped: true },
  ],
}

describe('facts of a training', () => {
  it('shows the local time of the start without converting it', () => {
    const text = formatStart(entry.startedAt, 'en', true)
    expect(text).toContain('21')
    expect(text).toContain('23:30')
    expect(text).toContain('2026')
    expect(formatStart(entry.startedAt, 'en', false)).not.toContain('2026')
  })

  it('counts completed and skipped, and tells not played from not finished', () => {
    const facts = factsOf(entry, 'en')
    expect(facts).toMatchObject({ activeTime: '13:20', completed: 1, total: 3, skipped: 2 })
    expect(facts.exercises).toEqual([
      { name: 'A', time: '10:00', finished: true },
      { name: 'B', time: '03:20', finished: false },
      { name: 'C', time: null, finished: false },
    ])
    expect(factsOf({ ...entry, aborted: true }, 'en').skipped).toBeNull()
  })

  it('leaves out the suggestion that stands in the field already', () => {
    const entries = [{ ...entry, partner: 'Jonas' }, { ...entry, uuid: 'x', partner: 'Jo' }]
    expect(suggestionsFor(entries, ' Jo ')).toEqual(['Jonas'])
  })

  it('counts a countdown in seconds', () => {
    expect(wholeSeconds('00:05')).toBe('5')
    expect(wholeSeconds('01:10')).toBe('70')
  })
})

describe('size of the timer', () => {
  it('fits a landscape phone and grows on a large window, within the screen', () => {
    const phone = timerSize({ column: 500, height: 380, pause: false, scale: 1 })
    expect(phone).toBeGreaterThanOrEqual(96)
    expect(phone).toBeLessThanOrEqual(150)
    expect(timerSize({ column: 700, height: 870, pause: false, scale: 1 })).toBeGreaterThan(150)
    expect(timerSize({ column: 500, height: 380, pause: true, scale: 1 })).toBeLessThanOrEqual(72)
    expect(timerSize({ column: 700, height: 870, pause: true, scale: 1 })).toBe(144)
    expect(timerSize({ column: 200, height: 870, pause: false, scale: 1 }) * 2.8).toBeLessThanOrEqual(200)
    expect(farTimeSize(400, 900) * 2.8).toBeLessThanOrEqual(400)
  })
})

const view: RunView = {
  phase: 'run',
  planName: 'Plan',
  number: 1,
  count: 2,
  segments: [{ weight: 60000, done: 0.5 }, { weight: 60000, done: 0 }],
  exercise: {
    id: 'a', name: 'Falkenberg', category: 'footwork', duration: '02:00', switch: true,
    diagram: { playerA: { x: 0, y: -150 }, arrows: [], strokes: [], markers: [] },
  },
  next: { id: 'b', name: 'Serve short', category: 'serve_return', duration: '01:00', switch: false },
  player: 'A',
  remaining: '00:30',
  phaseTotal: '01:00',
  paused: false,
  leftHanded: { leftA: false, leftB: false },
}

function fakeTraining(initial: RunView = view) {
  const training = {
    view: shallowRef<RunView | null>(initial),
    pause: vi.fn(),
    resume: vi.fn(),
    skip: vi.fn(),
    restart: vi.fn(),
    stop: vi.fn(),
    setLeftHanded: vi.fn(),
  }
  provideApp({ training } as unknown as App)
  return training
}

const button = (name: string): HTMLButtonElement => {
  const found = [...document.body.querySelectorAll('button')].find(
    (b) => b.getAttribute('aria-label') === name || b.textContent?.trim() === name,
  )
  if (!found) throw new Error(`no button ${name}`)
  return found
}

const click = async (name: string) => {
  button(name).click()
  await nextTick()
}

const mounted = (component: Parameters<typeof mount>[0]) => mount(component, { attachTo: document.body })

describe('timer', () => {
  it('shows exercise, player, progress and next one, and steers', async () => {
    const training = fakeTraining()
    mounted(Run)
    for (const text of ['Exercise 1 of 2', 'Falkenberg', 'Player A', 'then B', '00:30', 'of 01:00 per player',
      'Serve short']) expect(document.body.textContent).toContain(text)
    await click('Pause')
    expect(training.pause).toHaveBeenCalled()
    await click('Start the phase again')
    expect(training.restart).toHaveBeenCalled()
    training.view.value = { ...view, paused: true }
    await nextTick()
    await click('Resume')
    expect(training.resume).toHaveBeenCalled()
  })

  it('asks before ending', async () => {
    const training = fakeTraining()
    mounted(Run)
    await click('End')
    expect(training.stop).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('You are at exercise 1 of 2.')
    const confirm = [...document.body.querySelectorAll('dialog button')].find((b) => b.textContent?.trim() === 'End')
    ;(confirm as HTMLButtonElement).click()
    expect(training.stop).toHaveBeenCalled()
  })

  it('counts down in seconds and can start at once', async () => {
    const training = fakeTraining({ ...view, phase: 'countdown', remaining: '00:05' })
    mounted(Run)
    expect(document.body.textContent).toContain('Get ready')
    expect(document.body.textContent).toContain('Player A begins')
    expect(document.body.querySelector('[data-time]')?.textContent?.trim()).toBe('5')
    await click('Start now')
    expect(training.skip).toHaveBeenCalled()
  })

  it('shows what comes in a pause, without a player', () => {
    fakeTraining({ ...view, phase: 'pause', player: null, next: null })
    mounted(Run)
    expect(document.body.textContent).toContain('Pause after exercise 1 of 2')
    expect(document.body.textContent).toContain('Up next')
    expect(document.body.textContent).not.toContain('Player A')
  })

  it('switches to the far view and back with a tap on the time', async () => {
    fakeTraining()
    mounted(Run)
    await click('00:30, Large view')
    expect(document.body.textContent).not.toContain('Up next')
    expect(document.body.textContent).toContain('Falkenberg')
    await click('00:30, All controls')
    expect(document.body.textContent).toContain('Up next')
  })

  it('offers left-handed switches only for a drawing', async () => {
    const training = fakeTraining()
    mounted(Run)
    button('Left-handednobody').click()
    await nextTick()
    await vi.waitFor(() => expect(document.body.textContent).toContain('Player A is left-handed'))
    ;(document.body.querySelector('[role=switch]') as HTMLButtonElement).click()
    expect(training.setLeftHanded).toHaveBeenCalledWith('a', { leftA: true, leftB: false })
    training.view.value = { ...view, exercise: { ...view.exercise!, diagram: undefined } }
    await nextTick()
    expect(document.body.textContent).not.toContain('nobody')
  })
})

describe('form after the training', () => {
  function fakeResult(save = vi.fn().mockResolvedValue({ result: 'saved' })) {
    const result = { result: { status: 'waiting', entry }, save, discard: vi.fn() }
    const history = { state: shallowRef({ status: 'ready', entries: [{ ...entry, partner: 'Jonas' }] }) }
    provideApp({ result, history } as unknown as App)
    return result
  }

  it('takes a suggestion and saves', async () => {
    const result = fakeResult()
    mounted(Result)
    expect(document.body.textContent).toContain('Well done')
    await click('Jonas')
    await click('Save')
    expect(result.save).toHaveBeenCalledWith({ partner: 'Jonas', note: '' })
  })

  it('keeps what was typed over a reload', async () => {
    fakeResult()
    const first = mounted(Result)
    await first.find('textarea').setValue('good')
    first.unmount()
    mounted(Result)
    expect((document.body.querySelector('textarea') as HTMLTextAreaElement).value).toBe('good')
  })

  it('asks before discarding', async () => {
    const result = fakeResult()
    mounted(Result)
    await click('Discard')
    expect(result.discard).not.toHaveBeenCalled()
    const confirm = [...document.body.querySelectorAll('dialog button')].find(
      (b) => b.textContent?.trim() === 'Discard',
    )
    ;(confirm as HTMLButtonElement).click()
    expect(result.discard).toHaveBeenCalled()
  })

  it('says that saving failed and stays', async () => {
    fakeResult(vi.fn().mockResolvedValue({ result: 'failed' }))
    mounted(Result)
    const scrolled = vi.fn()
    Element.prototype.scrollIntoView = scrolled
    await click('Save')
    await vi.waitFor(() => expect(scrolled).toHaveBeenCalled())
    expect(document.body.textContent).toContain('could not be saved')
  })
})

/** what the shell provides to a page */
function shell() {
  const navigator = {
    state: shallowRef({ tab: 'log', pages: [] }),
    open: vi.fn(),
    close: vi.fn().mockResolvedValue(true),
    selectTab: vi.fn(),
    setGuard: vi.fn(),
  }
  return { navigator, provide: { [NAVIGATOR as symbol]: navigator, [PAGE as symbol]: { key: 1 } } }
}

function fakeHistory(entries: HistoryEntry[] = [{ ...entry, partner: 'Jonas', note: 'fine' }]) {
  const state = shallowRef<unknown>({ status: 'ready', entries })
  return {
    state,
    load: vi.fn(),
    uuids: () => new Set(entries.map((e) => e.uuid)),
    edit: vi.fn().mockResolvedValue(true),
    delete: vi.fn().mockResolvedValue(true),
    import: vi.fn().mockResolvedValue(1),
    add: vi.fn(),
  }
}

const dialogButton = (name: string) => [...document.body.querySelectorAll<HTMLButtonElement>('dialog button')]
  .find((b) => b.textContent?.trim() === name)!

describe('log', () => {
  const page = (history: ReturnType<typeof fakeHistory>) => {
    provideApp({ history, today: shallowRef(new Date(2026, 11, 28)), training: {},
      dataFolder: { folderStore: () => null } } as unknown as App)
    const { navigator, provide } = shell()
    mount(Log, { attachTo: document.body, global: { provide } })
    return navigator
  }

  it('groups by month, sums the newest one and opens a training', async () => {
    const navigator = page(fakeHistory())
    for (const text of ['October: 1 training', '13 min active', 'October 2026', 'Plan', 'with Jonas', '13:20']) {
      expect(document.body.textContent).toContain(text)
    }
    ;([...document.body.querySelectorAll('button')].find((b) => b.textContent?.includes('with Jonas'))!).click()
    expect(navigator.open).toHaveBeenCalledWith(`/log/${entry.uuid}`, 1)
  })

  it('shows a long log in steps', async () => {
    const many = Array.from({ length: 250 }, (_, i) => ({ ...entry, uuid: `u${i}` }))
    page(fakeHistory(many))
    const rows = () => document.body.querySelectorAll('li').length
    expect(rows()).toBe(100)
    await click('Show older trainings')
    expect(rows()).toBe(200)
  })

  it('offers "Today" without trainings', async () => {
    const navigator = page(fakeHistory([]))
    expect(document.body.textContent).toContain('No training yet')
    await click('Go to Today')
    expect(navigator.selectTab).toHaveBeenCalledWith('today')
  })
})

describe('one training of the log', () => {
  const page = (history = fakeHistory()) => {
    provideApp({ history } as unknown as App)
    const { navigator, provide } = shell()
    mount(LogEntry, { attachTo: document.body, props: { uuid: entry.uuid }, global: { provide } })
    return { history, navigator }
  }
  const note = () => document.body.querySelector('textarea')

  it('changes partner and note with "Apply" only', async () => {
    const { history } = page()
    await click('Edit')
    note()!.value = 'better'
    note()!.dispatchEvent(new Event('input'))
    await nextTick()
    expect(history.edit).not.toHaveBeenCalled()
    await click('Apply')
    expect(history.edit).toHaveBeenCalledWith(entry.uuid, 'Jonas', 'better')
  })

  it('closes the inner view on "Back", and asks if something would be lost', async () => {
    page()
    await click('Edit')
    note()!.value = 'other'
    note()!.dispatchEvent(new Event('input'))
    await nextTick()
    expect(closeTopOverlay()).toBe(true)
    await nextTick()
    expect(document.body.textContent).toContain('Your changes to this training are not saved.')
    dialogButton('Discard').click()
    await nextTick()
    expect(note()).toBeNull()
  })

  it('asks before deleting and leaves the page once', async () => {
    const { history, navigator } = page()
    history.delete.mockImplementation(async () => {
      history.state.value = { status: 'ready', entries: [] }
      return true
    })
    await click('Delete training')
    expect(history.delete).not.toHaveBeenCalled()
    dialogButton('Delete').click()
    await vi.waitFor(() => expect(navigator.close).toHaveBeenCalledTimes(1))
  })
})

describe('backup sheet', () => {
  it('lists the exports of a data folder and asks before replacing those of the day', async () => {
    const files = new Map<string, Uint8Array>()
    const store = {
      list: async () => [...files.keys()].map((name) => ({ name, size: 1, lastModified: 1 })),
      read: async (_folder: string, name: string) => files.get(name) ?? null,
      write: vi.fn(async (_folder: string, name: string, bytes: Uint8Array) => void files.set(name, bytes)),
      delete: async (_folder: string, name: string) => void files.delete(name),
    }
    provideApp({ history: fakeHistory(), dataFolder: { folderStore: () => store } } as unknown as App)
    const show = async () => {
      const mounted = mount(BackupSheet, { attachTo: document.body, props: { open: true } })
      await nextTick()
      await nextTick()
      return mounted
    }
    const row = (name: string) =>
      [...document.body.querySelectorAll('button')].find((b) => b.textContent?.includes(name))!

    let mounted = await show()
    row('Export').click()
    await vi.waitFor(() => expect(mounted.emitted('close')).toBeTruthy())
    expect(store.write).toHaveBeenCalledTimes(2)
    mounted.unmount()
    document.body.innerHTML = ''

    mounted = await show()
    row('Export').click()
    await vi.waitFor(() => expect(document.body.textContent).toContain('Replace the export?'))
    expect(store.write).toHaveBeenCalledTimes(2)
    dialogButton('Overwrite').click()
    await vi.waitFor(() => expect(store.write).toHaveBeenCalledTimes(4))
    mounted.unmount()
    document.body.innerHTML = ''

    await show()
    row('Import').click()
    const exported = () => [...document.body.querySelectorAll('button')]
      .find((b) => b.textContent?.trim().startsWith('training-log-'))
    await vi.waitFor(() => expect(exported()).toBeTruthy())
    exported()!.click()
    await vi.waitFor(() => expect(document.body.textContent).toContain('1 already there'))
  })

  const sheet = async (history = fakeHistory()) => {
    provideApp({ history, dataFolder: { folderStore: () => null } } as unknown as App)
    const mounted = mount(BackupSheet, { attachTo: document.body, props: { open: true } })
    await nextTick()
    await nextTick()
    return { history, mounted }
  }

  it('downloads both files with the browser storage', async () => {
    const names: string[] = []
    URL.createObjectURL = () => 'blob:x'
    URL.revokeObjectURL = () => undefined
    const anchor = vi.spyOn(HTMLAnchorElement.prototype, 'click')
    anchor.mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download)
    })
    const { mounted } = await sheet()
    ;([...document.body.querySelectorAll('button')].find((b) => b.textContent?.includes('Export'))!).click()
    await vi.waitFor(() => expect(mounted.emitted('close')).toBeTruthy())
    expect(names.map((n) => n.slice(-4))).toEqual(['json', '.csv'])
    anchor.mockRestore()
  })

  it('previews a picked file before anything is taken over', async () => {
    const { history } = await sheet(fakeHistory([]))
    const text = JSON.stringify({
      format: 1, kind: 'history', exported_at: '2026-10-22T19:30:00+02:00',
      entries: [{
        uuid: entry.uuid, started_at: '2026-10-21T18:05:00+02:00', plan_id: 'p', plan_name: 'Plan',
        total_duration: '10m', aborted: false, exercises: [{ id: 'a', name: 'A', active: '10m', skipped: false }],
      }],
    })
    const input = document.body.querySelector('input[type=file]') as HTMLInputElement
    const picked = {
      name: 'log.json',
      slice: () => ({ arrayBuffer: async () => new TextEncoder().encode(text).buffer }),
    }
    Object.defineProperty(input, 'files', { configurable: true, value: [picked] })
    input.dispatchEvent(new Event('change'))
    await vi.waitFor(() => expect(document.body.textContent).toContain('1 new entry'))
    expect(history.import).not.toHaveBeenCalled()
    await click('Take over 1 entry')
    expect(history.import).toHaveBeenCalled()
  })
})

describe('"Back" during a training', () => {
  it('closes an open sheet first, and never leaves the training', async () => {
    const history = createMemoryHistory()
    const component = { render: () => null }
    const router = createRouter({
      history,
      routes: [{ path: '/', component, meta: { tab: 'today' } }, { path: '/log', component, meta: { tab: 'log' } }],
    })
    const navigator = new Navigator(router, history)
    navigator.covered = () => true
    await router.push('/')
    await router.push('/log')
    const close = vi.fn()
    const unregister = registerOverlay(close)
    const back = async () => {
      router.back()
      await new Promise((resolve) => setTimeout(resolve, 20))
    }

    await back()
    expect(close).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.path).toBe('/log')
    unregister()
    await back()
    expect(router.currentRoute.value.path).toBe('/log')
  })
})
