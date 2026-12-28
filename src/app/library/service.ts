// SPDX-License-Identifier: GPL-3.0-or-later
// The library as the pages see it: reactive state and the operations of the Android view models (SPEC 6.1–6.4).
import { computed, shallowRef, type ComputedRef, type ShallowRef } from 'vue'
import type { Handedness } from '../../core/diagram/mirror'
import { copyExerciseForm, exerciseFormOf, validateExercise } from '../../core/editing/exerciseForm'
import type { Exercise, Plan, Schedule, Weekday } from '../../core/model'
import { uniqueSlug } from '../../core/slug/slug'
import { t } from '../../i18n'
import { showSnackbar } from '../../ui/snackbar'
import type { LeftHandedStore } from '../leftHanded'
import {
  daysOf, documents, exerciseMap, plansUsing, takenIds, takenNames, type Library, type LibraryState,
} from './library'
import type { LibraryRepository, SaveResult } from './repository'

export interface EditorSave {
  result: 'saved' | 'idTaken' | 'failed'
  /** the id the document has now; a new name gives a new one */
  id: string
}

export interface Deleted { kind: 'exercise' | 'plan'; id: string }

export class LibraryService {
  readonly state: ShallowRef<LibraryState> = shallowRef({ status: 'loading' })
  /** null until the folder has been read */
  readonly library: ComputedRef<Library | null> =
    computed(() => (this.state.value.status === 'ready' ? this.state.value.library : null))
  /** readable documents */
  readonly exercises = computed(() => (this.library.value ? documents(this.library.value.exercises) : []))
  readonly plans = computed(() => (this.library.value ? documents(this.library.value.plans) : []))
  readonly exercisesById = computed(() =>
    this.library.value ? exerciseMap(this.library.value) : new Map<string, Exercise>())
  private readonly deletedListeners = new Set<(deleted: Deleted) => void>()
  private unsubscribe: () => void = () => undefined
  private current!: LibraryRepository

  constructor(
    repository: LibraryRepository,
    private readonly leftHanded: LeftHandedStore,
    private readonly changed: () => void = () => undefined,
  ) {
    this.use(repository)
  }

  get repository(): LibraryRepository {
    return this.current
  }

  /** Another data folder. */
  use(repository: LibraryRepository): void {
    this.unsubscribe()
    this.current = repository
    this.state.value = repository.state
    this.unsubscribe = repository.subscribe(() => (this.state.value = repository.state))
  }

  refresh(): Promise<void> {
    return this.current.refresh()
  }

  onDeleted(listener: (deleted: Deleted) => void): void {
    this.deletedListeners.add(listener)
  }

  exercise(id: string): Exercise | undefined {
    return this.exercises.value.find((e) => e.id === id)
  }

  plan(id: string): Plan | undefined {
    return this.plans.value.find((p) => p.id === id)
  }

  /** The id an exercise or plan has now, for pages that were opened before it was renamed. */
  currentId(kind: 'exercise' | 'plan', id: string): string {
    return this.current.renames.reduce((now, r) => (r.kind === kind && r.from === now ? r.to : now), id)
  }

  plansUsing(exerciseId: string): Plan[] {
    return this.library.value ? plansUsing(this.library.value, exerciseId) : []
  }

  daysOf(planId: string): Weekday[] {
    return this.library.value ? daysOf(this.library.value, planId) : []
  }

  /** `original` is null for a new exercise; validate the form before (core/editing/exerciseForm). */
  async saveExercise(exercise: Exercise, original: Exercise | null): Promise<EditorSave> {
    const saved = await this.write(exercise, original)
    if (saved.result === 'saved' && original && saved.id !== original.id) {
      await this.leftHanded.renameExercise(original.id, saved.id)
    }
    this.changed()
    return saved
  }

  /** `hands`: the left-handed players by exercise id, saved with the plan (SPEC 6.4). */
  async savePlan(plan: Plan, original: Plan | null, hands: ReadonlyMap<string, Handedness>): Promise<EditorSave> {
    const saved = await this.write(plan, original)
    if (saved.result === 'saved') {
      const used = new Set(plan.entries.map((e) => e.exercise))
      if (original && saved.id !== original.id) await this.leftHanded.renamePlan(original.id, saved.id)
      await this.leftHanded.replace(saved.id, new Map([...hands].filter(([id]) => used.has(id))))
    }
    this.changed()
    return saved
  }

  async saveSchedule(schedule: Schedule, replaceInvalid = false): Promise<SaveResult> {
    const result = await this.current.saveSchedule(schedule, replaceInvalid)
    this.changed()
    return result
  }

  /** false if it failed. `suffix` is t('editor_copy_suffix'). */
  async copyExercise(id: string, suffix: string): Promise<boolean> {
    const source = this.exercise(id)
    const library = this.library.value
    if (!source || !library) return false
    const ids = takenIds(library.exercises)
    const names = takenNames(library.exercises)
    const result = validateExercise(copyExerciseForm(exerciseFormOf(source), suffix, ids, names), ids, names)
    if (!result.ok) return false
    const created = (await this.current.create(result.exercise)) === 'created'
    this.changed()
    return created
  }

  /** Deletes and offers to take it back; false if it failed. */
  async deleteExercise(id: string): Promise<boolean> {
    const exercise = this.exercise(id)
    const repository = this.current
    if ((await repository.deleteExercise(id)) !== 'deleted') return false
    this.deleted({ kind: 'exercise', id })
    if (exercise) {
      this.offerUndo(exercise.name, async () => (await repository.create(exercise)) === 'created')
    }
    return true
  }

  async deletePlan(id: string): Promise<boolean> {
    const plan = this.plan(id)
    const repository = this.current
    const hands = this.leftHanded.of(id)
    const { result, days } = await repository.deletePlan(id)
    if (result === 'failed') return false
    await this.leftHanded.replace(id, new Map())
    this.deleted({ kind: 'plan', id })
    if (plan) {
      this.offerUndo(plan.name, async () => {
        const restored = (await repository.restorePlan(plan, days)) === 'created'
        if (restored) await this.leftHanded.replace(id, hands)
        return restored
      })
    }
    return true
  }

  private async write(document: Exercise | Plan, original: Exercise | Plan | null): Promise<EditorSave> {
    const repository = this.current
    if (!original) {
      const created = await repository.create(document)
      const result = created === 'created' ? 'saved' : created === 'exists' ? 'idTaken' : 'failed'
      return { result, id: document.id }
    }
    let id = original.id
    if (document.name !== original.name.trim()) {
      const library = this.library.value
      if (!library) return { result: 'failed', id }
      const taken = takenIds(document.kind === 'exercise' ? library.exercises : library.plans)
      taken.delete(original.id)
      id = uniqueSlug(document.name, taken)
    }
    let saved: SaveResult
    if (id === original.id) saved = await repository.save({ ...document, id })
    else if (document.kind === 'exercise') saved = await repository.renameExercise({ ...document, id }, original.id)
    else saved = await repository.renamePlan({ ...document, id }, original.id)
    return { result: saved === 'saved' ? 'saved' : 'failed', id }
  }

  private deleted(deleted: Deleted): void {
    this.deletedListeners.forEach((listener) => listener(deleted))
    this.changed()
  }

  private offerUndo(name: string, restore: () => Promise<boolean>): void {
    showSnackbar(t('undo_deleted', name), {
      actionLabel: t('undo_action'),
      onAction: () => void restore().then((ok) => {
        this.changed()
        if (!ok) showSnackbar(t('undo_failed', name), { error: true })
      }),
    })
  }
}
