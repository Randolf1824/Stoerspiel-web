// SPDX-License-Identifier: GPL-3.0-or-later
// A real folder through the File System Access API (SPEC 11.2), shared with Syncthing or an editor.
import type { FileEntry, FileStore, Folder } from './fileStore'

/** What TypeScript does not know yet of the File System Access API. */
// `values()` is in the DOM library of TypeScript already.
export interface DirectoryHandle extends FileSystemDirectoryHandle {
  queryPermission?(options: { mode: 'readwrite' }): Promise<PermissionState>
  requestPermission?(options: { mode: 'readwrite' }): Promise<PermissionState>
}

type Picker = (options: { mode: 'readwrite'; id: string }) => Promise<DirectoryHandle>
const picker = (): Picker | undefined =>
  (globalThis as { showDirectoryPicker?: Picker }).showDirectoryPicker?.bind(globalThis)

export const folderAccessSupported = (): boolean => picker() !== undefined

/** Needs the activation of a click. null if the user closes the picker. */
export async function pickDirectory(): Promise<DirectoryHandle | null> {
  try {
    return (await picker()?.({ mode: 'readwrite', id: 'stoerspiel' })) ?? null
  } catch (error) {
    if ((error as DOMException).name === 'AbortError') return null
    throw error
  }
}

export const hasPermission = async (handle: DirectoryHandle): Promise<boolean> =>
  ((await handle.queryPermission?.({ mode: 'readwrite' })) ?? 'granted') === 'granted'

/** Needs the activation of a click. */
export const askPermission = async (handle: DirectoryHandle): Promise<boolean> =>
  ((await handle.requestPermission?.({ mode: 'readwrite' })) ?? 'granted') === 'granted'

export const SUBFOLDERS = ['exercises', 'plans', 'history'] as const

export class FolderFileStore implements FileStore {
  constructor(private readonly root: DirectoryHandle) {}

  /** Missing subfolders are made (SPEC 5.1). */
  async ensureFolders(): Promise<void> {
    for (const name of SUBFOLDERS) await this.root.getDirectoryHandle(name, { create: true })
  }

  async list(folder: Folder): Promise<FileEntry[]> {
    const directory = await this.directory(folder)
    const entries: FileEntry[] = []
    for await (const handle of directory.values()) {
      if (handle.kind !== 'file') continue
      // Swap files of the browser and of Syncthing are none of the app's business.
      if (!handle.name.toLowerCase().endsWith('.json') && !handle.name.toLowerCase().endsWith('.csv')) continue
      try {
        const file = await handle.getFile()
        entries.push({ name: handle.name, size: file.size, lastModified: file.lastModified })
      } catch {
        // Gone in the meantime, or locked: listed so that reading it reports what is wrong.
        entries.push({ name: handle.name, size: 0, lastModified: 0 })
      }
    }
    return entries
  }

  async read(folder: Folder, name: string, limit: number): Promise<Uint8Array | null> {
    try {
      const handle = await (await this.directory(folder)).getFileHandle(name)
      const file = await handle.getFile()
      return new Uint8Array(await file.slice(0, limit + 1).arrayBuffer())
    } catch (error) {
      if ((error as DOMException).name === 'NotFoundError') return null
      throw error
    }
  }

  async write(folder: Folder, name: string, bytes: Uint8Array): Promise<void> {
    const handle = await (await this.directory(folder)).getFileHandle(name, { create: true })
    // The browser writes aside and swaps on close, so the old file stays if this fails.
    const stream = await handle.createWritable()
    try {
      await stream.write(new Uint8Array(bytes))
      await stream.close()
    } catch (error) {
      await stream.abort().catch(() => undefined)
      throw error
    }
  }

  async delete(folder: Folder, name: string): Promise<void> {
    try {
      await (await this.directory(folder)).removeEntry(name)
    } catch (error) {
      if ((error as DOMException).name !== 'NotFoundError') throw error
    }
  }

  private async directory(folder: Folder): Promise<FileSystemDirectoryHandle> {
    return folder === '' ? this.root : this.root.getDirectoryHandle(folder, { create: true })
  }
}
