// SPDX-License-Identifier: GPL-3.0-or-later
// A data folder in memory: for tests.
import { filePath, type FileEntry, type FileStore, type Folder } from './fileStore'

export class MemoryFileStore implements FileStore {
  readonly files = new Map<string, { bytes: Uint8Array; lastModified: number }>()
  failWrites?: (path: string) => boolean
  failLists = false
  largestRead = 0
  private time = 0

  async list(folder: Folder): Promise<FileEntry[]> {
    if (this.failLists) throw new Error('cannot list')
    return [...this.files].flatMap(([path, file]) => {
      const name = path.slice(folder === '' ? 0 : folder.length + 1)
      if (filePath(folder, name) !== path || name.includes('/')) return []
      return [{ name, size: file.bytes.length, lastModified: file.lastModified }]
    })
  }

  async read(folder: Folder, name: string, limit: number): Promise<Uint8Array | null> {
    const bytes = this.files.get(filePath(folder, name))?.bytes.slice(0, limit + 1)
    this.largestRead = Math.max(this.largestRead, bytes?.length ?? 0)
    return bytes ?? null
  }

  async write(folder: Folder, name: string, bytes: Uint8Array): Promise<void> {
    const path = filePath(folder, name)
    if (this.failWrites?.(path)) throw new Error('cannot write')
    this.files.set(path, { bytes: bytes.slice(), lastModified: ++this.time })
  }

  async delete(folder: Folder, name: string): Promise<void> {
    this.files.delete(filePath(folder, name))
  }
}
