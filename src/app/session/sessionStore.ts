// SPDX-License-Identifier: GPL-3.0-or-later
// The running training or its result, never both (SPEC 5.4, 6.7). The result in memory is what counts; the storage
// follows it. Writes happen one after the other, in the order they were asked for.
import { shallowRef } from 'vue'
import type { History, HistoryEntry } from '../../core/model'
import type { Snapshot } from '../../core/run/controller'
import { decodeResult, decodeSnapshot, encodeResult, encodeSnapshot } from '../../core/run/snapshot'
import type { KeyValueStore } from '../storage/idb'

export type PendingResult =
  | { status: 'loading' }
  | { status: 'none' }
  | { status: 'waiting'; entry: HistoryEntry }

const KEY = 'session'
type Stored = { snapshot?: unknown; result?: unknown } | undefined

export class SessionStore {
  readonly result = shallowRef<PendingResult>({ status: 'loading' })
  private tail: Promise<unknown> = Promise.resolve()

  /** `isSaved`: whether the log has this training already; a tab may die between saving and settling it. */
  constructor(
    private readonly kv: KeyValueStore,
    private readonly isSaved: (uuid: string) => Promise<boolean>,
    private readonly changed: () => void = () => undefined,
  ) {}

  /** At the start, and when another tab has changed the session. */
  async load(): Promise<void> {
    await this.tail
    const entry = decodeResult((await this.stored())?.result)
    const saved = entry !== null && (await this.isSaved(entry.uuid))
    this.result.value = entry && !saved ? { status: 'waiting', entry } : { status: 'none' }
    if (saved) await this.write(() => this.kv.delete(KEY))
  }

  /** The training that was interrupted, or null. */
  async snapshot(): Promise<Snapshot | null> {
    await this.tail
    return decodeSnapshot((await this.stored())?.snapshot)
  }

  /** Keeps the state of the running training. A result that waits is never overwritten. */
  save(snapshot: Snapshot): Promise<void> {
    const value = { snapshot: encodeSnapshot(snapshot) }
    return this.write(async () => {
      if (this.result.value.status !== 'waiting') await this.kv.set(KEY, value)
    })
  }

  /** Replaces the state by the result. It waits at once; the promise resolves when it is written or cannot be. */
  finish(history: History): Promise<void> {
    if (this.result.value.status === 'waiting') return Promise.resolve()
    const waiting: PendingResult = { status: 'waiting', entry: history.entries[0]! }
    this.result.value = waiting
    const value = { result: encodeResult(history) }
    return this.write(async () => {
      if (this.result.value === waiting) await this.kv.set(KEY, value)
    })
  }

  /** The result with this uuid is saved in the log or discarded. */
  settle(uuid: string): Promise<void> {
    const current = this.result.value
    if (current.status !== 'waiting' || current.entry.uuid !== uuid) return Promise.resolve()
    this.result.value = { status: 'none' }
    return this.write(() => this.kv.delete(KEY))
  }

  private async stored(): Promise<Stored> {
    const value = await this.kv.get(KEY).catch(() => undefined)
    return typeof value === 'object' && value !== null ? (value as Stored) : undefined
  }

  private write(change: () => Promise<void>): Promise<void> {
    const next = this.tail.then(change).then(this.changed).catch(() => undefined)
    this.tail = next
    return next
  }
}
