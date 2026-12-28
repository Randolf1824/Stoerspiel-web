// SPDX-License-Identifier: GPL-3.0-or-later
// The trainings the user has saved (SPEC 5.2, 6.7). Each row is a history document of its own, so that it is read
// through the SafeImporter like everything else (SPEC 11.2).
import { shallowRef } from 'vue'
import type { HistoryEntry } from '../../core/model'
import { decodeResult, encodeResult } from '../../core/run/snapshot'
import { transaction } from '../storage/idb'

export type HistoryState =
  | { status: 'loading' }
  | { status: 'ready'; entries: HistoryEntry[] }
  /** the log cannot be read, which says nothing about whether there are trainings */
  | { status: 'failed' }

const rowOf = (entry: HistoryEntry): string =>
  encodeResult({ kind: 'history', exportedAt: entry.startedAt, entries: [entry] })

export class HistoryRepository {
  readonly state = shallowRef<HistoryState>({ status: 'loading' })

  constructor(private readonly database: IDBDatabase, private readonly changed: () => void = () => undefined) {}

  async load(): Promise<void> {
    try {
      const rows = await transaction<unknown[]>(this.database, 'history', 'readonly', (s) => s.getAll())
      const entries = (rows ?? []).flatMap((row) => decodeResult(row) ?? [])
      this.state.value = { status: 'ready', entries }
    } catch {
      this.state.value = { status: 'failed' }
    }
  }

  /** null if the log cannot be read. */
  uuids(): Set<string> | null {
    const state = this.state.value
    return state.status === 'ready' ? new Set(state.entries.map((e) => e.uuid)) : null
  }

  async exists(uuid: string): Promise<boolean> {
    try {
      return (await transaction(this.database, 'history', 'readonly', (s) => s.getKey(uuid))) !== undefined
    } catch {
      return false
    }
  }

  /** A training that is there already stays as it is, which counts as success. */
  async add(entry: HistoryEntry): Promise<boolean> {
    return (await this.import([entry])) !== null
  }

  /** All new ones or none; the number added, or null if it failed. */
  async import(entries: readonly HistoryEntry[]): Promise<number | null> {
    try {
      let added = 0
      const rows = entries.map((e) => [e.uuid, rowOf(e)] as const)
      await transaction(this.database, 'history', 'readwrite', (store) => {
        for (const [uuid, row] of rows) {
          store.getKey(uuid).onsuccess = (event) => {
            if ((event.target as IDBRequest).result !== undefined) return
            store.add(row, uuid)
            added++
          }
        }
      })
      await this.reload()
      return added
    } catch {
      return null
    }
  }

  /** Partner and note only; false if it failed or the training is gone. */
  async edit(uuid: string, partner: string | undefined, note: string | undefined): Promise<boolean> {
    const state = this.state.value
    const entry = state.status === 'ready' ? state.entries.find((e) => e.uuid === uuid) : undefined
    if (!entry || !(await this.exists(uuid))) return false
    const next = { ...entry }
    delete next.partner
    delete next.note
    if (partner !== undefined) next.partner = partner
    if (note !== undefined) next.note = note
    try {
      const row = rowOf(next)
      await transaction(this.database, 'history', 'readwrite', (s) => void s.put(row, uuid))
      await this.reload()
      return true
    } catch {
      return false
    }
  }

  async delete(uuid: string): Promise<boolean> {
    try {
      await transaction(this.database, 'history', 'readwrite', (s) => void s.delete(uuid))
      await this.reload()
      return true
    } catch {
      return false
    }
  }

  private async reload(): Promise<void> {
    await this.load()
    this.changed()
  }
}
