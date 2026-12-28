// SPDX-License-Identifier: GPL-3.0-or-later
// Conflicts and renaming for QR codes, shared files and the starter set (SPEC 6.6, 6.9).
import { emit } from '../json/emitter'
import type { Exercise, Plan } from '../model'
import { nameKey, numberedName } from '../slug/names'
import { uniqueSlug } from '../slug/slug'

/** What to do with an object whose id is taken by one with other content. */
export type Resolution = 'keepBoth' | 'overwrite' | 'skip'
export type ImportType = 'exercise' | 'plan'
export type ItemState = 'new' | 'identical' | 'conflict'

/** The key of a choice: an imported object by the id it came with. */
export const itemKey = (type: ImportType, id: string): string => `${type}:${id}`

export interface ImportItem {
  key: string
  type: ImportType
  /** the id it came with */
  id: string
  name: string
  state: ItemState
  /** what can be chosen; empty unless the state is `conflict` */
  options: Resolution[]
  resolution: Resolution | null
  /** the id the object has on this device afterwards */
  targetId: string
}

/** `exercises` and `plans` are what has to be written, under their final ids. */
export interface Merge { items: ImportItem[]; exercises: Exercise[]; plans: Plan[] }

/**
 * The files of the data folder by the id in their name, in lower case. null stands for a file that is there but
 * cannot be read; it is never replaced.
 */
export interface LocalLibrary {
  exercises: ReadonlyMap<string, Exercise | null>
  plans: ReadonlyMap<string, Plan | null>
}

export interface MergeOptions {
  /** for conflicts, by `itemKey`; one that is not offered counts as not made */
  choices?: ReadonlyMap<string, Resolution>
  /** false for the starter set, which never replaces a file */
  allowOverwrite?: boolean
}

export function mergeImport(
  exercises: readonly Exercise[],
  plans: readonly Plan[],
  local: LocalLibrary,
  options: MergeOptions = {},
): Merge {
  const merged = mergeType('exercise', exercises, local.exercises, options)
  // The references are adjusted first: a plan that now names another exercise is another plan.
  const renamed = new Map(merged.items.filter((i) => i.targetId !== i.id).map((i) => [i.id, i.targetId]))
  const adjusted = plans.map((plan) => ({
    ...plan,
    entries: plan.entries.map((e) => ({ ...e, exercise: renamed.get(e.exercise) ?? e.exercise })),
  }))
  const mergedPlans = mergeType('plan', adjusted, local.plans, options)
  return { items: [...merged.items, ...mergedPlans.items], exercises: merged.written, plans: mergedPlans.written }
}

function mergeType<T extends Exercise | Plan>(
  type: ImportType,
  incoming: readonly T[],
  local: ReadonlyMap<string, T | null>,
  { choices, allowOverwrite = true }: MergeOptions,
): { items: ImportItem[]; written: T[] } {
  const items: ImportItem[] = []
  const written: T[] = []
  // A new id must not hit a local file, nor another object of this import.
  const taken = new Set([...local.keys(), ...incoming.map((d) => d.id)])
  const newNames = new Set<string>()
  for (const document of incoming) {
    const { id } = document
    const key = itemKey(type, id)
    const existing = local.get(id)
    let state: ItemState = 'conflict'
    if (!local.has(id)) state = 'new'
    else if (existing) {
      const same = { ...existing, id, name: unnumbered(existing.name, document.name) }
      // The emitter writes every object in one way.
      if (emit(same, 'compact') === emit(document, 'compact')) state = 'identical'
    }
    const offered: Resolution[] = []
    if (state === 'conflict') {
      offered.push('keepBoth')
      if (allowOverwrite && existing) offered.push('overwrite')
      if (type === 'exercise' && existing) offered.push('skip')
    }
    const choice = choices?.get(key)
    const resolution = choice && offered.includes(choice) ? choice : (offered[0] ?? null)
    let targetId = id
    if (resolution === 'keepBoth') {
      targetId = uniqueSlug(id, taken)
      taken.add(targetId)
    }
    let name = document.name
    if (state === 'new' || resolution === 'overwrite' || resolution === 'keepBoth') {
      // The file that is replaced gives its name free.
      const names = new Set(newNames)
      for (const [localId, other] of local) if (other && localId !== targetId) names.add(nameKey(other.name))
      name = numberedName(name, names)
      newNames.add(nameKey(name))
      written.push({ ...document, id: targetId, name })
    }
    items.push({ key, type, id, name, state, options: offered, resolution, targetId })
  }
  return { items, written }
}

// "Block (2)" counts as "Block": the number was added by an earlier import.
function unnumbered(local: string, incoming: string): string {
  if (!local.startsWith(`${incoming} (`) || !local.endsWith(')')) return local
  const number = local.slice(incoming.length + 2, -1)
  return /^[0-9]+$/.test(number) && Number(number) >= 2 ? incoming : local
}
