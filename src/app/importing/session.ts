// SPDX-License-Identifier: GPL-3.0-or-later
// What waits to be imported (SPEC 6.6): only results of the SafeImporter pass through here, never the data.
import { computed, shallowRef, type ComputedRef, type ShallowRef } from 'vue'
import { mergeImport, type ImportItem, type Merge, type Resolution } from '../../core/importing/importMerge'
import type { Exercise, ImportResult, Issue, Plan } from '../../core/model'
import { importShared, maxBytes } from '../../core/security/safeImporter'
import { localFiles, type LibraryState } from '../library/library'
import type { LibraryRepository } from '../library/repository'

/** A file that could not be read at all; the code belongs to the app, not to the format. */
export const UNREADABLE = 'file.unreadable'

export type ImportSource =
  | { type: 'qr'; parts: number }
  | { type: 'file'; name: string }
  /** the starter set, which never replaces a file (SPEC 6.9) */
  | { type: 'examples' }

export type Incoming = { source: ImportSource } & (
  | { type: 'documents'; exercises: Exercise[]; plans: Plan[]; warnings: Issue[] }
  | { type: 'refused'; issues: Issue[] }
)

export type ImportError = 'changed' | 'failed' | 'failedPartly'

export interface ImportView {
  status: 'loading' | 'ready' | 'nothingNew' | 'refused'
  source: ImportSource
  /** name of the plan or the single exercise, if there is one */
  title?: string
  exercises: number
  added: number
  conflicts: ImportItem[]
  warnings: Issue[]
  issues: Issue[]
  busy: boolean
  error?: ImportError
}

interface Answers {
  incoming: Incoming | null
  choices: ReadonlyMap<string, Resolution>
  busy: boolean
  error?: ImportError
}
const NO_ANSWERS: Answers = { incoming: null, choices: new Map(), busy: false }

const issue = (code: string): Issue => ({ code, path: '', severity: 'error', args: {} })
/** As the sender calls the file, for display only; control characters are not shown. */
const displayName = (name: string) => name.replace(/[\p{Cc}\u{202a}-\u{202e}\u{2066}-\u{2069}]/gu, '').slice(0, 80)

export class ImportSession {
  private readonly incoming = shallowRef<Incoming | null>(null)
  private readonly answers = shallowRef<Answers>(NO_ANSWERS)
  /** reactive: the preview, null if nothing waits */
  readonly view: ComputedRef<ImportView | null>
  private merge: Merge | null = null

  constructor(
    private readonly library: () => LibraryRepository,
    private readonly state: ShallowRef<LibraryState>,
    private readonly examples: () => (Exercise | Plan)[],
    private readonly imported: () => void = () => undefined,
  ) {
    this.view = computed(() => this.render())
  }

  offer(source: ImportSource, result: ImportResult): void {
    const read = result.ok ? result.document : null
    let next: Incoming
    if (!result.ok) next = { type: 'refused', source, issues: result.issues }
    else if (read?.kind === 'bundle') {
      const { exercises, plan } = read
      next = { type: 'documents', source, exercises, plans: [plan], warnings: result.warnings }
    } else if (read?.kind === 'exercise') {
      next = { type: 'documents', source, exercises: [read], plans: [], warnings: result.warnings }
    } else next = { type: 'refused', source, issues: [issue('schema.wrong_kind')] }
    this.show(next)
  }

  /** A picked, dropped or opened file; at most one byte beyond the limit is read (SPEC 4.9). */
  async offerFile(file: File): Promise<void> {
    const source: ImportSource = { type: 'file', name: displayName(file.name) }
    try {
      this.offer(source, importShared(new Uint8Array(await file.slice(0, maxBytes('bundle') + 1).arrayBuffer())))
    } catch {
      this.show({ type: 'refused', source, issues: [issue(UNREADABLE)] })
    }
  }

  /** "Add the examples again" of the settings. */
  addExamples(): void {
    const list = this.examples()
    this.show({
      type: 'documents',
      source: { type: 'examples' },
      exercises: list.filter((d): d is Exercise => d.kind === 'exercise'),
      plans: list.filter((d): d is Plan => d.kind === 'plan'),
      warnings: [],
    })
  }

  choose(key: string, resolution: Resolution): void {
    const incoming = this.incoming.value
    if (!incoming || this.answers.value.busy) return
    const choices = new Map(this.mine(incoming).choices).set(key, resolution)
    this.answers.value = { incoming, choices, busy: false }
  }

  close(): void {
    if (this.answers.value.busy) return
    this.answers.value = NO_ANSWERS
    this.incoming.value = null
  }

  async confirm(): Promise<void> {
    const incoming = this.incoming.value
    void this.view.value
    const expected = this.merge
    if (incoming?.type !== 'documents' || !expected || this.answers.value.busy) return
    const { choices } = this.mine(incoming)
    this.answers.value = { incoming, choices, busy: true }
    const allowOverwrite = incoming.source.type !== 'examples'
    const outcome = await this.library()
      .import(incoming.exercises, incoming.plans, choices, allowOverwrite, expected)
    if (outcome === 'done') {
      this.answers.value = NO_ANSWERS
      this.incoming.value = null
      this.imported()
    } else this.answers.value = { incoming, choices, busy: false, error: outcome }
  }

  private show(next: Incoming): void {
    if (this.answers.value.busy) return
    this.incoming.value = next
    // The preview compares against the folder as it is now.
    if (next.type === 'documents') void this.library().refresh()
  }

  private mine(incoming: Incoming): Answers {
    return this.answers.value.incoming === incoming ? this.answers.value : NO_ANSWERS
  }

  private render(): ImportView | null {
    this.merge = null
    const incoming = this.incoming.value
    if (!incoming) return null
    const base: ImportView = {
      status: 'loading', source: incoming.source, exercises: 0, added: 0, conflicts: [], warnings: [], issues: [],
      busy: false,
    }
    if (incoming.type === 'refused') return { ...base, status: 'refused', issues: incoming.issues }
    const state = this.state.value
    if (state.status !== 'ready') return state.status === 'failed' ? { ...base, error: 'failed' } : base
    const mine = this.mine(incoming)
    const examples = incoming.source.type === 'examples'
    const merge = mergeImport(incoming.exercises, incoming.plans, localFiles(state.library), {
      choices: mine.choices, allowOverwrite: !examples,
    })
    this.merge = merge
    const conflicts = merge.items.filter((i) => i.state === 'conflict')
    const nothing = merge.exercises.length === 0 && merge.plans.length === 0 && conflicts.length === 0
    const single = (list: { name: string }[]) => (list.length === 1 ? list[0]!.name : undefined)
    return {
      ...base,
      status: nothing ? 'nothingNew' : 'ready',
      title: examples ? undefined : (single(incoming.plans) ?? single(incoming.exercises)),
      exercises: incoming.exercises.length,
      added: merge.items.filter((i) => i.state === 'new').length,
      conflicts,
      warnings: incoming.warnings,
      busy: mine.busy,
      error: mine.error,
    }
  }
}
