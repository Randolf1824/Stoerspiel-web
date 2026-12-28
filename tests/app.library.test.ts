// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 5.1, 6.1, 6.2, 6.4, 6.6, 11.2: the data folder, its operations, all or nothing.
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { emit } from '../src/core/json/emitter'
import { mergeImport } from '../src/core/importing/importMerge'
import type { Exercise, Plan } from '../src/core/model'
import { localFiles } from '../src/app/library/library'
import { LibraryRepository } from '../src/app/library/repository'
import { IdbFileStore } from '../src/app/storage/idbStore'
import { openDatabase } from '../src/app/storage/idb'
import { MemoryFileStore } from '../src/app/storage/memory'

const exercise = (id: string, name = id): Exercise => ({
  kind: 'exercise', id, name, category: 'technique', duration: 60, playStyles: [], rubbers: [], playerSwitch: false,
})
const plan = (id: string, ...exercises: string[]): Plan =>
  ({ kind: 'plan', id, name: id, entries: exercises.map((e) => ({ exercise: e })) })
const text = (store: MemoryFileStore, path: string) => {
  const bytes = store.files.get(path)?.bytes
  return bytes && new TextDecoder().decode(bytes)
}

async function setUp() {
  const store = new MemoryFileStore()
  const repository = new LibraryRepository(store)
  await repository.create(exercise('a'))
  await repository.create(plan('p', 'a'))
  await repository.saveSchedule({ kind: 'schedule', days: { mon: 'p', fri: 'p' } })
  return { store, repository }
}

const valid = (repository: LibraryRepository) => {
  const library = repository.library!
  return {
    exercises: library.exercises.flatMap((f) => (f.status === 'valid' ? [f.document.id] : [])),
    plans: library.plans.flatMap((f) => (f.status === 'valid' ? [f.document] : [])),
  }
}

describe('library repository', () => {
  it('keeps a broken file with its issues and never replaces it', async () => {
    const { store, repository } = await setUp()
    await store.write('exercises', 'broken.json', new TextEncoder().encode('{'))
    await repository.refresh()
    const broken = repository.library!.exercises.find((f) => f.fileName === 'broken.json')
    expect(broken?.status).toBe('invalid')
    expect(await repository.save(exercise('broken'))).toBe('refused')
    expect(await repository.create(exercise('broken'))).toBe('exists')
    expect(text(store, 'exercises/broken.json')).toBe('{')
  })

  it('does not read more of a file than one byte beyond its limit', async () => {
    const { store, repository } = await setUp()
    await store.write('exercises', 'big.json', new Uint8Array(70_000))
    await repository.refresh()
    const big = repository.library!.exercises.find((f) => f.fileName === 'big.json')
    expect(big?.status === 'invalid' && big.issues[0]!.code).toBe('security.too_large')
    expect(store.largestRead).toBeLessThanOrEqual(64 * 1024 + 1)
  })

  it('renames a plan together with the schedule', async () => {
    const { store, repository } = await setUp()
    expect(await repository.renamePlan({ ...plan('q', 'a') }, 'p')).toBe('saved')
    expect(store.files.has('plans/p.json')).toBe(false)
    expect(repository.library!.schedule).toMatchObject({ document: { days: { mon: 'q', fri: 'q' } } })
    expect(repository.renames).toEqual([{ kind: 'plan', from: 'p', to: 'q' }])
  })

  it('leaves everything as it was if a rename fails half way', async () => {
    const { store, repository } = await setUp()
    const before = new Map([...store.files].map(([k, v]) => [k, new TextDecoder().decode(v.bytes)]))
    store.failWrites = (path) => path === 'plans/p.json'
    expect(await repository.renameExercise(exercise('b'), 'a')).toBe('failed')
    store.failWrites = undefined
    expect(new Map([...store.files].map(([k, v]) => [k, new TextDecoder().decode(v.bytes)]))).toEqual(before)
  })

  it('takes a deleted plan out of the schedule and gives back the days that are still free', async () => {
    const { repository } = await setUp()
    await repository.create(plan('other', 'a'))
    expect(await repository.deletePlan('p')).toEqual({ result: 'deleted', days: ['mon', 'fri'] })
    await repository.saveSchedule({ kind: 'schedule', days: { mon: 'other' } })
    expect(await repository.restorePlan(plan('p', 'a'), ['mon', 'fri'])).toBe('created')
    expect(repository.library!.schedule).toMatchObject({ document: { days: { mon: 'other', fri: 'p' } } })
  })

  it('writes an import as a whole or not at all, and only as previewed', async () => {
    const { store, repository } = await setUp()
    const incoming = [exercise('a', 'other content'), exercise('n')]
    const plans = [plan('p2', 'a', 'n')]
    const expected = mergeImport(incoming, plans, localFiles(repository.library!))
    store.failWrites = (path) => path === 'plans/p2.json'
    expect(await repository.import(incoming, plans, new Map(), true, expected)).toBe('failed')
    expect(valid(repository).exercises).toEqual(['a'])
    store.failWrites = undefined
    await repository.create(exercise('n', 'meanwhile'))
    expect(await repository.import(incoming, plans, new Map(), true, expected)).toBe('changed')
    const again = mergeImport(incoming, plans, localFiles(repository.library!))
    expect(await repository.import(incoming, plans, new Map(), true, again)).toBe('done')
    expect(valid(repository).exercises.sort()).toEqual(['a', 'a-2', 'n', 'n-2'])
  })

  it('adds examples without touching existing files', async () => {
    const { store, repository } = await setUp()
    const before = text(store, 'exercises/a.json')
    expect(await repository.add([exercise('a', 'x'), exercise('z')])).toBe(true)
    expect(text(store, 'exercises/a.json')).toBe(before)
    expect(text(store, 'exercises/z.json')).toBe(emit(exercise('z'), 'file'))
  })

  it('reports a folder that cannot be listed', async () => {
    const { store, repository } = await setUp()
    store.failLists = true
    await repository.refresh()
    expect(repository.state.status).toBe('failed')
  })
})

describe('IndexedDB file store', () => {
  it('has the structure of the data folder', async () => {
    const store = new IdbFileStore(await openDatabase('files-test'))
    await store.write('exercises', 'a.json', new Uint8Array([1, 2, 3]))
    await store.write('', 'schedule.json', new Uint8Array([4]))
    expect((await store.list('exercises')).map((e) => [e.name, e.size])).toEqual([['a.json', 3]])
    expect((await store.list('')).map((e) => e.name)).toEqual(['schedule.json'])
    expect(await store.read('exercises', 'a.json', 1)).toEqual(new Uint8Array([1, 2]))
    await store.delete('exercises', 'a.json')
    expect(await store.read('exercises', 'a.json', 10)).toBeNull()
  })
})
