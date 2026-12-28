// SPDX-License-Identifier: GPL-3.0-or-later
// The content of one data folder (port of the Android LibraryRepository). Every file is read through the
// SafeImporter, only changed files are read again, and all writing goes through here, one operation at a time.
import { emit } from '../../core/json/emitter'
import { mergeImport, type Merge, type Resolution } from '../../core/importing/importMerge'
import type { Exercise, Plan, Schedule, Weekday } from '../../core/model'
import { importDocument, maxBytes } from '../../core/security/safeImporter'
import type { FileEntry, FileStore, Folder } from '../storage/fileStore'
import { localFiles, type Library, type LibraryFile, type LibraryState } from './library'

export type SaveResult =
  | 'saved'
  /** there is a file of that name which the app cannot read; it is never overwritten */
  | 'refused'
  | 'failed'
export type CreateResult = 'created' | 'exists' | 'failed'
export type ImportOutcome = 'done' | 'changed' | 'failed' | 'failedPartly'
export type DeleteResult =
  | 'deleted'
  /** the plan is gone, but the schedule could not be changed and still names it */
  | 'deletedScheduleKept'
  | 'failed'
export interface Rename { kind: 'exercise' | 'plan'; from: string; to: string }

const SCHEDULE_FILE = 'schedule.json'

interface Target { folder: Folder; name: string; document?: Exercise | Plan | Schedule }
const targetOf = (document: Exercise | Plan): Target =>
  ({ folder: document.kind === 'exercise' ? 'exercises' : 'plans', name: `${document.id}.json`, document })
const scheduleTarget = (document: Schedule): Target => ({ folder: '', name: SCHEDULE_FILE, document })

interface Read { entry: FileEntry; file: LibraryFile<unknown> }

type Lock = <T>(work: () => Promise<T>) => Promise<T>

/** One operation at a time, also across tabs where the browser can do that. */
function createLock(): Lock {
  let tail: Promise<unknown> = Promise.resolve()
  return <T>(work: () => Promise<T>): Promise<T> => {
    const run = (): Promise<T> => {
      const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
      return locks ? (locks.request('stoerspiel-library', work) as Promise<T>) : work()
    }
    const next = tail.then(run, run)
    tail = next.catch(() => undefined)
    return next
  }
}

export class LibraryRepository {
  state: LibraryState = { status: 'loading' }
  /** in the order they happened, for pages that still hold an old id */
  readonly renames: Rename[] = []
  private readonly cache = new Map<string, Read>()
  private readonly locked = createLock()
  private readonly listeners = new Set<() => void>()

  constructor(private readonly store: FileStore) {}

  get library(): Library | null {
    return this.state.status === 'ready' ? this.state.library : null
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Reads what changed. To be called whenever the app becomes visible (SPEC 5.1). */
  refresh(): Promise<void> {
    return this.locked(() => this.reload())
  }

  /** Writes a document over the file of its id, unless that one cannot be read. */
  save(document: Exercise | Plan): Promise<SaveResult> {
    return this.locked(async () => {
      const target = targetOf(document)
      try {
        if (await this.isProtected(target)) return 'refused'
        await this.write(target)
      } catch {
        await this.reload()
        return 'failed'
      }
      await this.reload()
      return 'saved'
    })
  }

  /** Writes a new file, only if there is none of that name (SPEC 6.2). */
  create(document: Exercise | Plan): Promise<CreateResult> {
    return this.locked(async () => {
      const target = targetOf(document)
      try {
        if ((await this.filesNamed(target)).length > 0) return 'exists'
        await this.write(target)
      } catch {
        await this.reload()
        return 'failed'
      }
      await this.reload()
      return 'created'
    })
  }

  /** Writes under the new id, repoints the plans and deletes the file of `from`: all of it or nothing. */
  renameExercise(exercise: Exercise, from: string): Promise<SaveResult> {
    return this.rename('exercise', exercise, from, (library) =>
      library.plans.flatMap((file) => {
        if (file.status !== 'valid' || !file.document.entries.some((e) => e.exercise === from)) return []
        const entries = file.document.entries.map((e) => (e.exercise === from ? { ...e, exercise: exercise.id } : e))
        return [targetOf({ ...file.document, entries })]
      }))
  }

  /** As for an exercise; here it is the schedule that points at the plan. */
  renamePlan(plan: Plan, from: string): Promise<SaveResult> {
    return this.rename('plan', plan, from, (library) => {
      const file = library.schedule
      if (file?.status !== 'valid' || !Object.values(file.document.days).includes(from)) return []
      const days = Object.fromEntries(
        Object.entries(file.document.days).map(([day, id]) => [day, id === from ? plan.id : id]))
      return [scheduleTarget({ kind: 'schedule', days })]
    })
  }

  deleteExercise(id: string): Promise<DeleteResult> {
    return this.locked(async () => {
      const deleted = await this.attempt(() => this.store.delete('exercises', `${id}.json`))
      await this.reload()
      return deleted ? 'deleted' : 'failed'
    })
  }

  /** Also takes the plan out of the schedule (SPEC 6.4); `days` are those it was on, to be given back. */
  deletePlan(id: string): Promise<{ result: DeleteResult; days: Weekday[] }> {
    return this.locked(async () => {
      let days: Weekday[] = []
      if (!(await this.attempt(() => this.store.delete('plans', `${id}.json`)))) {
        await this.reload()
        return { result: 'failed' as const, days }
      }
      let kept = false
      try {
        const schedule = await this.readSchedule()
        if (schedule && schedule.status !== 'valid') kept = true
        else if (schedule) {
          const all = Object.entries(schedule.document.days) as [Weekday, string][]
          const named = all.filter(([, plan]) => plan === id).map(([day]) => day)
          if (named.length > 0) {
            const others = Object.fromEntries(all.filter(([, plan]) => plan !== id))
            await this.write(scheduleTarget({ kind: 'schedule', days: others }))
            days = named
          }
        }
      } catch {
        kept = true
      }
      await this.reload()
      return { result: kept ? ('deletedScheduleKept' as const) : ('deleted' as const), days }
    })
  }

  /** Brings a deleted plan back if its id is free, with those of its days that are still free (SPEC 6.1). */
  async restorePlan(plan: Plan, days: readonly Weekday[]): Promise<CreateResult> {
    const created = await this.create(plan)
    if (created !== 'created' || days.length === 0) return created
    await this.locked(async () => {
      try {
        const file = await this.readSchedule()
        if (file && file.status !== 'valid') return
        const kept = file?.document.days ?? {}
        const free = days.filter((day) => !(day in kept))
        if (free.length === 0) return
        const added = Object.fromEntries(free.map((day) => [day, plan.id]))
        await this.write(scheduleTarget({ kind: 'schedule', days: { ...kept, ...added } }))
      } catch {
        // The days stay empty.
      }
      await this.reload()
    })
    return created
  }

  /** `replaceInvalid`: the user agreed to replace a schedule file the app cannot read (SPEC 4.10). */
  saveSchedule(schedule: Schedule, replaceInvalid = false): Promise<SaveResult> {
    return this.locked(async () => {
      try {
        if (!replaceInvalid) {
          const present = await this.readSchedule()
          if (present && present.status !== 'valid') return 'refused'
        }
        await this.write(scheduleTarget(schedule))
      } catch {
        await this.reload()
        return 'failed'
      }
      await this.reload()
      return 'saved'
    })
  }

  /** Writes those for which there is no file yet (SPEC 6.9). false if not all could be written. */
  add(list: readonly (Exercise | Plan)[]): Promise<boolean> {
    return this.locked(async () => {
      let complete = true
      try {
        for (const document of list) {
          const target = targetOf(document)
          if ((await this.filesNamed(target)).length === 0) await this.write(target)
        }
      } catch {
        complete = false
      }
      await this.reload()
      return complete
    })
  }

  /**
   * All of an import or none of it (SPEC 4.9): exercises first, plans last. `expected` is what the preview showed;
   * if something else would happen now, nothing is written.
   */
  import(
    exercises: readonly Exercise[],
    plans: readonly Plan[],
    choices: ReadonlyMap<string, Resolution>,
    allowOverwrite: boolean,
    expected: Merge,
  ): Promise<ImportOutcome> {
    return this.locked(async () => {
      await this.reload()
      if (!this.library) return 'failed'
      const merge = mergeImport(exercises, plans, localFiles(this.library), { choices, allowOverwrite })
      if (JSON.stringify(merge) !== JSON.stringify(expected)) return 'changed'
      const outcome = await this.writeAll([...merge.exercises, ...merge.plans].map(targetOf))
      this.cache.clear()
      await this.reload()
      return outcome
    })
  }

  private rename(
    kind: Rename['kind'],
    document: Exercise | Plan,
    from: string,
    references: (library: Library) => Target[],
  ): Promise<SaveResult> {
    return this.locked(async () => {
      await this.reload()
      const library = this.library
      if (!library) return 'failed'
      const old: Target = { folder: targetOf(document).folder, name: `${from}.json` }
      const target = targetOf(document)
      try {
        if ((await this.isProtected(old)) || (await this.filesNamed(target)).length > 0) return 'refused'
      } catch {
        return 'failed'
      }
      const outcome = await this.writeAll([target, ...references(library)], old)
      this.cache.clear()
      if (outcome === 'done') this.renames.push({ kind, from, to: document.id })
      await this.reload()
      return outcome === 'done' ? 'saved' : 'failed'
    })
  }

  private async writeAll(writes: readonly Target[], remove?: Target): Promise<ImportOutcome> {
    // What each target holds now, null if there is no file: that is what a failure goes back to.
    const before: (Uint8Array | null)[] = []
    try {
      for (const { folder, name } of writes) before.push(await this.store.read(folder, name, maxBytes('bundle')))
    } catch {
      return 'failed'
    }
    let started = 0
    try {
      for (const target of writes) {
        started++
        await this.write(target)
      }
      if (remove) await this.store.delete(remove.folder, remove.name)
    } catch {
      let restored = true
      for (let i = started - 1; i >= 0; i--) {
        const { folder, name } = writes[i]!
        const content = before[i]
        const undone = await this.attempt(async () => {
          if (content) await this.store.write(folder, name, content)
          else await this.store.delete(folder, name)
        })
        // A file that could not be written is as before if the store replaces as a whole.
        if (!undone && !(await this.holds(folder, name, content ?? null))) restored = false
      }
      return restored ? 'failed' : 'failedPartly'
    }
    return 'done'
  }

  private async holds(folder: Folder, name: string, content: Uint8Array | null): Promise<boolean> {
    try {
      const now = await this.store.read(folder, name, maxBytes('bundle'))
      if (!now || !content) return now === content
      return now.length === content.length && now.every((byte, i) => byte === content[i])
    } catch {
      return false
    }
  }

  private async attempt(work: () => Promise<void>): Promise<boolean> {
    try {
      await work()
      return true
    } catch {
      return false
    }
  }

  private async write({ folder, name, document }: Target): Promise<void> {
    this.cache.delete(`${folder}/${name}`)
    await this.store.write(folder, name, new TextEncoder().encode(emit(document!, 'file')))
  }

  /** Some file systems ignore the case of names. */
  private async filesNamed({ folder, name }: Target): Promise<FileEntry[]> {
    const wanted = name.toLowerCase()
    return (await this.store.list(folder)).filter((entry) => entry.name.toLowerCase() === wanted)
  }

  /** Whether the target is a file the app cannot read and therefore must keep. */
  private async isProtected(target: Target): Promise<boolean> {
    for (const entry of await this.filesNamed(target)) {
      const file = await this.read(target.folder, entry)
      if (file && file.status !== 'valid') return true
    }
    return false
  }

  private async readSchedule(): Promise<LibraryFile<Schedule> | null> {
    const entry = (await this.store.list('')).find((e) => e.name === SCHEDULE_FILE)
    return entry ? ((await this.read('', entry)) as LibraryFile<Schedule> | null) : null
  }

  private async reload(): Promise<void> {
    try {
      const exercises = await this.load<Exercise>('exercises')
      const plans = await this.load<Plan>('plans')
      const schedule = await this.readSchedule()
      this.state = { status: 'ready', library: { exercises, plans, schedule } }
    } catch {
      this.state = { status: 'failed' }
    }
    this.listeners.forEach((listener) => listener())
  }

  private async load<T>(folder: 'exercises' | 'plans'): Promise<LibraryFile<T>[]> {
    const entries = (await this.store.list(folder))
      .filter((e) => e.name.toLowerCase().endsWith('.json'))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    const files: (LibraryFile<unknown> | null)[] = []
    // Several at once: opening files is what takes time with a large library (SPEC 7).
    for (let i = 0; i < entries.length; i += 8) {
      files.push(...(await Promise.all(entries.slice(i, i + 8).map((entry) => this.read(folder, entry)))))
    }
    return files.filter((file) => file !== null) as LibraryFile<T>[]
  }

  /** null if the file is gone by now. */
  private async read(folder: Folder, entry: FileEntry): Promise<LibraryFile<unknown> | null> {
    const key = `${folder}/${entry.name}`
    const cached = this.cache.get(key)
    // Without a modification time a change of the same size would go unnoticed.
    if (cached && entry.lastModified !== 0 && cached.entry.size === entry.size &&
      cached.entry.lastModified === entry.lastModified) return cached.file
    const kind = folder === 'exercises' ? 'exercise' : folder === 'plans' ? 'plan' : 'schedule'
    const base = { fileName: entry.name, lastModified: entry.lastModified }
    let bytes: Uint8Array | null
    try {
      bytes = await this.store.read(folder, entry.name, maxBytes(kind))
    } catch {
      return { ...base, status: 'unreadable' }
    }
    if (!bytes) return null
    const result = importDocument(bytes, kind, kind === 'schedule' ? undefined : entry.name)
    const file: LibraryFile<unknown> = result.ok
      ? { ...base, status: 'valid', document: result.document, warnings: result.warnings }
      : { ...base, status: 'invalid', issues: result.issues }
    this.cache.set(key, { entry, file })
    return file
  }
}
