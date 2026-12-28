// SPDX-License-Identifier: GPL-3.0-or-later
// Where exercises and plans are kept (SPEC 5.1, 11.2): the browser storage, or a folder the user has chosen.
import { shallowRef } from 'vue'
import type { SettingsStore } from './settings'
import type { FileStore } from './storage/fileStore'
import {
  askPermission, folderAccessSupported, FolderFileStore, hasPermission, pickDirectory, type DirectoryHandle,
} from './storage/folderStore'
import type { KeyValueStore } from './storage/idb'

export type DataFolderState =
  | { status: 'loading' }
  | { status: 'ready'; mode: 'browser' }
  | { status: 'ready'; mode: 'folder'; name: string }
  /** `permission`: access has to be allowed again; `missing`: the folder is gone or cannot be used */
  | { status: 'unavailable'; reason: 'permission' | 'missing' }

const HANDLE_KEY = 'folder'

export class DataFolder {
  readonly state = shallowRef<DataFolderState>({ status: 'loading' })
  /** the last chosen folder could not be used */
  readonly choiceFailed = shallowRef(false)
  /** whether this browser can use a real folder at all */
  readonly supported = folderAccessSupported()
  private handle: DirectoryHandle | null = null
  private store: FileStore
  private tail: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly browser: FileStore,
    private readonly settings: SettingsStore,
    private readonly kv: KeyValueStore,
    private readonly changed: (store: FileStore) => void,
  ) {
    this.store = browser
  }

  /** The real folder, for the history exports; null with the browser storage. */
  folderStore(): FileStore | null {
    return this.state.value.status === 'ready' && this.state.value.mode === 'folder' ? this.store : null
  }

  /** At the start and whenever the app becomes visible: the folder may be gone by now. */
  check(): Promise<void> {
    return this.inTurn(() => this.look())
  }

  /** Call directly from a click. */
  async choose(): Promise<void> {
    // The picker stays outside of the queue: it needs the activation of the click.
    let handle: DirectoryHandle | null
    try {
      handle = await pickDirectory()
    } catch {
      this.choiceFailed.value = true
      return
    }
    if (handle) await this.inTurn(() => this.adopt(handle))
  }

  /** "Allow access"; call directly from a click. */
  async allow(): Promise<void> {
    const handle = this.handle
    if (!handle) return this.choose()
    try {
      if (await askPermission(handle)) await this.check()
    } catch {
      this.unavailable('missing')
    }
  }

  /** Nothing is copied over (SPEC 11.2). */
  useBrowser(): Promise<void> {
    return this.inTurn(async () => {
      await this.settings.update({ dataMode: 'browser' })
      this.choiceFailed.value = false
      this.ready(this.browser, { mode: 'browser' })
    })
  }

  private inTurn(step: () => Promise<void>): Promise<void> {
    const next = this.tail.then(step, step)
    this.tail = next.catch(() => undefined)
    return next
  }

  private async look(): Promise<void> {
    if (this.settings.values.dataMode === 'browser') return this.ready(this.browser, { mode: 'browser' })
    this.handle ??= ((await this.kv.get(HANDLE_KEY).catch(() => undefined)) as DirectoryHandle | undefined) ?? null
    const handle = this.handle
    if (!handle) return this.unavailable('missing')
    try {
      if (!(await hasPermission(handle))) return this.unavailable('permission')
      const state = this.state.value
      // The same folder keeps what has been read.
      const same = state.status === 'ready' && state.mode === 'folder'
      const store = new FolderFileStore(handle)
      await store.ensureFolders()
      if (!same) this.ready(store, { mode: 'folder', name: handle.name })
    } catch {
      this.unavailable('missing')
    }
  }

  private async adopt(handle: DirectoryHandle): Promise<void> {
    try {
      const store = new FolderFileStore(handle)
      await store.ensureFolders()
      await this.kv.set(HANDLE_KEY, handle)
      await this.settings.update({ dataMode: 'folder' })
      this.handle = handle
      this.choiceFailed.value = false
      this.ready(store, { mode: 'folder', name: handle.name })
    } catch {
      this.choiceFailed.value = true
    }
  }

  private ready(store: FileStore, mode: { mode: 'browser' } | { mode: 'folder'; name: string }): void {
    const before = this.state.value
    this.state.value = { status: 'ready', ...mode }
    if (store !== this.store || before.status !== 'ready') {
      this.store = store
      this.changed(store)
    }
  }

  private unavailable(reason: 'permission' | 'missing'): void {
    this.state.value = { status: 'unavailable', reason }
  }
}
