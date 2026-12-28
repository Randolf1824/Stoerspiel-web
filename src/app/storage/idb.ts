// SPDX-License-Identifier: GPL-3.0-or-later
// The one database of the app, with a small promise wrapper.

export const STORES = ['files', 'kv', 'history'] as const
export type StoreName = (typeof STORES)[number]

export function openDatabase(name = 'stoerspiel'): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1)
    request.onupgradeneeded = () => {
      for (const store of STORES) {
        if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store)
      }
    }
    request.onsuccess = () => {
      // A newer version of the app in another tab must not wait for this one.
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
    request.onerror = () => reject(request.error)
  })
}

/**
 * Runs `work` in one transaction and resolves when it is committed. `work` must not wait for anything but requests
 * of this transaction.
 */
export function transaction<T>(
  database: IDBDatabase,
  store: StoreName,
  mode: IDBTransactionMode,
  work: (objects: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const running = database.transaction(store, mode)
    const request = work(running.objectStore(store))
    running.oncomplete = () => resolve(request ? request.result : undefined)
    running.onabort = () => reject(running.error)
    running.onerror = () => reject(running.error)
  })
}

/** Key and value pairs of the app itself (settings, session, folder handle). */
export interface KeyValueStore {
  get(key: string): Promise<unknown>
  set(key: string, value: unknown): Promise<void>
  delete(key: string): Promise<void>
}

export const idbKeyValue = (database: IDBDatabase): KeyValueStore => ({
  get: (key) => transaction<unknown>(database, 'kv', 'readonly', (s) => s.get(key)),
  set: async (key, value) => {
    await transaction(database, 'kv', 'readwrite', (s) => void s.put(value, key))
  },
  delete: async (key) => {
    await transaction(database, 'kv', 'readwrite', (s) => void s.delete(key))
  },
})

export function memoryKeyValue(values = new Map<string, unknown>()): KeyValueStore {
  return {
    get: async (key) => structuredClone(values.get(key)),
    set: async (key, value) => void values.set(key, structuredClone(value)),
    delete: async (key) => void values.delete(key),
  }
}
