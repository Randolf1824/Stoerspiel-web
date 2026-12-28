// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 4.9, 5.2, 5.4, 6.7, 6.9, 11.2: settings, log, pending result, import preview and examples.
import 'fake-indexeddb/auto'
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { shallowRef } from 'vue'
import type { HistoryEntry } from '../src/core/model'
import { exportLog, readBackup } from '../src/app/history/backup'
import { HistoryRepository } from '../src/app/history/repository'
import { ImportSession } from '../src/app/importing/session'
import { LibraryRepository } from '../src/app/library/repository'
import { SessionStore } from '../src/app/session/sessionStore'
import { readSettings, SettingsStore } from '../src/app/settings'
import { starterDocuments } from '../src/app/starter'
import { memoryKeyValue, openDatabase } from '../src/app/storage/idb'
import { MemoryFileStore } from '../src/app/storage/memory'

const entry = (n: number): HistoryEntry => ({
  uuid: `3f1c2a9e-7b4d-4e21-9c0a-1d2e3f4a5b${String(n).padStart(2, '0')}`,
  startedAt: `2026-10-${10 + n}T18:05:00+02:00`,
  planId: 'p',
  planName: 'Plan',
  totalDuration: 60,
  aborted: false,
  exercises: [{ id: 'a', name: 'A', active: 60, skipped: false }],
})

describe('starter set', () => {
  it('is byte-identical with testdata/valid/starter', () => {
    for (const folder of ['exercises', 'plans']) {
      const read = (root: string) => readdirSync(new URL(`${root}/${folder}/`, import.meta.url)).sort()
        .map((name) => [name, readFileSync(new URL(`${root}/${folder}/${name}`, import.meta.url), 'utf8')])
      expect(read('../src/app/starter')).toEqual(read('../testdata/valid/starter'))
    }
  })

  it('has twelve exercises and three plans, exercises first', () => {
    const kinds = starterDocuments().map((d) => d.kind)
    expect(kinds).toEqual([...Array<string>(12).fill('exercise'), ...Array<string>(3).fill('plan')])
  })
})

describe('settings', () => {
  it('has the defaults of the spec and ignores what is wrong', () => {
    expect(readSettings({ countdownSeconds: 99, appearance: 'pink', warning: 'no' })).toMatchObject({
      countdownSeconds: 30, appearance: 'system', warning: true, countdownOn: true, keepScreenOn: true,
      dataMode: 'browser',
    })
  })

  it('keeps changes, sounds included', async () => {
    const kv = memoryKeyValue()
    const first = new SettingsStore(kv, () => undefined)
    await first.update({ sounds: { warning: 'horn' }, language: 'de' })
    const second = new SettingsStore(kv, () => undefined)
    await second.load()
    expect(second.values).toMatchObject({ sounds: { warning: 'horn' }, language: 'de' })
  })
})

describe('history', () => {
  it('adds only new trainings, keeps the local one, edits and deletes', async () => {
    const history = new HistoryRepository(await openDatabase('history-test'))
    expect(await history.import([entry(1), entry(2)])).toBe(2)
    expect(await history.import([{ ...entry(1), planName: 'other' }, entry(3)])).toBe(1)
    expect(await history.edit(entry(1).uuid, 'Jonas', undefined)).toBe(true)
    expect(await history.delete(entry(2).uuid)).toBe(true)
    const state = history.state.value
    expect(state.status === 'ready' && state.entries.map((e) => [e.planName, e.partner]))
      .toEqual([['Plan', 'Jonas'], ['Plan', undefined]])
  })

  it('writes both export files or keeps both old ones, and asks before replacing', async () => {
    const folder = new MemoryFileStore()
    const day = new Date(2026, 11, 28)
    const nothing = () => undefined
    expect(await exportLog([], folder, day, false, nothing)).toBe('empty')
    expect(await exportLog([entry(1)], folder, day, false, nothing)).toBe('done')
    expect(await exportLog([entry(1)], folder, day, false, nothing)).toBe('exists')
    const before = folder.files.get('history/training-log-2026-12-28.json')!.bytes
    folder.failWrites = (path) => path.endsWith('.csv')
    expect(await exportLog([entry(1), entry(2)], folder, day, true, nothing)).toBe('failed')
    expect(folder.files.get('history/training-log-2026-12-28.json')!.bytes).toEqual(before)
    folder.failWrites = undefined
    const preview = await readBackup(folder, 'training-log-2026-12-28.json')
    expect(preview.type === 'preview' && preview.file.entries.length).toBe(1)
  })

  it('downloads both files without a folder', async () => {
    const names: string[] = []
    await exportLog([entry(1)], null, new Date(2026, 0, 2), false, (name) => names.push(name))
    expect(names).toEqual(['training-log-2026-01-02.json', 'training-log-2026-01-02.csv'])
  })
})

describe('session store', () => {
  const history = { kind: 'history' as const, exportedAt: entry(1).startedAt, entries: [entry(1)] }

  it('keeps one result until it is settled, also over a reload', async () => {
    const kv = memoryKeyValue()
    const first = new SessionStore(kv, async () => false)
    await first.load()
    await first.finish(history)
    await first.finish({ ...history, entries: [entry(2)] })
    const second = new SessionStore(kv, async () => false)
    await second.load()
    expect(second.result.value).toMatchObject({ status: 'waiting', entry: { uuid: entry(1).uuid } })
    await second.settle(entry(1).uuid)
    expect(await kv.get('session')).toBeUndefined()
  })

  it('drops a result that is in the log already', async () => {
    const kv = memoryKeyValue()
    const first = new SessionStore(kv, async () => false)
    await first.finish(history)
    const second = new SessionStore(kv, async () => true)
    await second.load()
    expect(second.result.value.status).toBe('none')
  })
})

describe('import session', () => {
  async function setUp() {
    const repository = new LibraryRepository(new MemoryFileStore())
    const state = shallowRef(repository.state)
    repository.subscribe(() => (state.value = repository.state))
    await repository.refresh()
    return { repository, session: new ImportSession(() => repository, state, starterDocuments) }
  }

  it('previews and takes over a shared file', async () => {
    const { repository, session } = await setUp()
    const exercise = readFileSync(new URL('../src/app/starter/exercises/falkenberg.json', import.meta.url))
    await session.offerFile(new File([exercise], 'falken\u{202e}berg.json'))
    expect(session.view.value).toMatchObject({
      status: 'ready', added: 1, title: 'Falkenberg', source: { type: 'file', name: 'falkenberg.json' },
    })
    await session.confirm()
    expect(session.view.value).toBeNull()
    expect(repository.library!.exercises).toHaveLength(1)
  })

  it('refuses a file that is too large without keeping anything of it', async () => {
    const { session } = await setUp()
    await session.offerFile(new File([new Uint8Array(600 * 1024)], 'big.json'))
    expect(session.view.value).toMatchObject({ status: 'refused', issues: [{ code: 'security.too_large' }] })
  })

  it('offers the examples without overwriting', async () => {
    const { repository, session } = await setUp()
    await repository.add(starterDocuments())
    await repository.save({ ...(starterDocuments()[0] as never as import('../src/core/model').Exercise), duration: 30 })
    session.addExamples()
    expect(session.view.value!.conflicts[0]!.options).not.toContain('overwrite')
  })
})
