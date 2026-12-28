// SPDX-License-Identifier: GPL-3.0-or-later
// The data folder, wherever it is kept (SPEC 5.1, 11.2).

/** '' is the folder itself, where schedule.json lies. */
export type Folder = '' | 'exercises' | 'plans' | 'history'

export interface FileEntry { name: string; size: number; lastModified: number }

/** Every method rejects if the storage cannot be used. */
export interface FileStore {
  list(folder: Folder): Promise<FileEntry[]>
  /** at most `limit + 1` bytes, so that a file over the limit is seen as such; null if there is no such file */
  read(folder: Folder, name: string, limit: number): Promise<Uint8Array | null>
  /** replaces the file as a whole */
  write(folder: Folder, name: string, bytes: Uint8Array): Promise<void>
  /** a missing file is fine */
  delete(folder: Folder, name: string): Promise<void>
}

export const filePath = (folder: Folder, name: string): string => (folder === '' ? name : `${folder}/${name}`)
