// SPDX-License-Identifier: GPL-3.0-or-later
// Who is left-handed at which exercise of which plan (SPEC 4.5). App internal, part of no file.
import { shallowRef } from 'vue'
import { RIGHT_HANDED, type Handedness } from '../core/diagram/mirror'
import type { KeyValueStore } from './storage/idb'

const KEY = 'leftHanded'

export class LeftHandedStore {
  // One mark "plan/exercise/player" per left-handed player; ids contain no slash (SPEC 4.1).
  private readonly marks = shallowRef<readonly string[]>([])
  private writing: Promise<unknown> = Promise.resolve()

  constructor(private readonly kv: KeyValueStore, private readonly changed: () => void = () => undefined) {}

  async load(): Promise<void> {
    const stored = await this.kv.get(KEY).catch(() => undefined)
    this.marks.value = Array.isArray(stored) ? stored.filter((m): m is string => typeof m === 'string') : []
  }

  /** Reactive, by exercise id; who is not listed is right-handed. */
  of(planId: string): Map<string, Handedness> {
    const result = new Map<string, Handedness>()
    for (const mark of this.marks.value) {
      const [plan, exercise, player] = mark.split('/')
      if (plan !== planId || !exercise) continue
      const hands = result.get(exercise) ?? { ...RIGHT_HANDED }
      if (player === 'A') hands.leftA = true
      if (player === 'B') hands.leftB = true
      result.set(exercise, hands)
    }
    return result
  }

  set(planId: string, exerciseId: string, hands: Handedness): Promise<void> {
    return this.change((marks) =>
      [...marks.filter((m) => !m.startsWith(`${planId}/${exerciseId}/`)), ...marksOf(planId, exerciseId, hands)])
  }

  /** Everything of the plan at once; an empty map forgets the plan. */
  replace(planId: string, hands: ReadonlyMap<string, Handedness>): Promise<void> {
    return this.change((marks) => [
      ...marks.filter((m) => !m.startsWith(`${planId}/`)),
      ...[...hands].flatMap(([exercise, value]) => marksOf(planId, exercise, value)),
    ])
  }

  renameExercise(from: string, to: string): Promise<void> {
    return this.rename(1, from, to)
  }

  renamePlan(from: string, to: string): Promise<void> {
    return this.rename(0, from, to)
  }

  private rename(part: number, from: string, to: string): Promise<void> {
    return this.change((marks) => marks.map((mark) => {
      const parts = mark.split('/')
      if (parts[part] === from) parts[part] = to
      return parts.join('/')
    }))
  }

  private async change(next: (marks: readonly string[]) => string[]): Promise<void> {
    const value = next(this.marks.value)
    this.marks.value = value
    this.writing = this.writing.then(() => this.kv.set(KEY, value)).then(this.changed).catch(() => undefined)
    await this.writing
  }
}

const marksOf = (planId: string, exerciseId: string, { leftA, leftB }: Handedness): string[] => [
  ...(leftA ? [`${planId}/${exerciseId}/A`] : []),
  ...(leftB ? [`${planId}/${exerciseId}/B`] : []),
]
