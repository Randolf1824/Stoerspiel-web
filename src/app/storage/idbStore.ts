// SPDX-License-Identifier: GPL-3.0-or-later
// The data folder in the browser storage (SPEC 11.2): the same names as on a disk.
import { filePath, type FileEntry, type FileStore, type Folder } from './fileStore'
import { transaction } from './idb'

interface StoredFile { bytes: Uint8Array; lastModified: number }

export class IdbFileStore implements FileStore {
  constructor(private readonly database: IDBDatabase) {}

  async list(folder: Folder): Promise<FileEntry[]> {
    const prefix = filePath(folder, '')
    const entries: FileEntry[] = []
    await transaction(this.database, 'files', 'readonly', (store) => {
      store.openCursor().onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result
        if (!cursor) return
        const key = String(cursor.key)
        const name = key.slice(prefix.length)
        if (key.startsWith(prefix) && !name.includes('/')) {
          const file = cursor.value as StoredFile
          entries.push({ name, size: file.bytes.length, lastModified: file.lastModified })
        }
        cursor.continue()
      }
    })
    return entries
  }

  async read(folder: Folder, name: string, limit: number): Promise<Uint8Array | null> {
    const file = await transaction<StoredFile | undefined>(
      this.database, 'files', 'readonly', (s) => s.get(filePath(folder, name)))
    return file ? new Uint8Array(file.bytes.subarray(0, limit + 1)) : null
  }

  async write(folder: Folder, name: string, bytes: Uint8Array): Promise<void> {
    const file: StoredFile = { bytes: new Uint8Array(bytes), lastModified: Date.now() }
    await transaction(this.database, 'files', 'readwrite', (s) => void s.put(file, filePath(folder, name)))
  }

  async delete(folder: Folder, name: string): Promise<void> {
    await transaction(this.database, 'files', 'readwrite', (s) => void s.delete(filePath(folder, name)))
  }
}
