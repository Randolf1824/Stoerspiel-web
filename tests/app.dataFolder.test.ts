// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 5.1, 11.2: choosing a folder, also while the app is checking the old one.
import { describe, expect, it } from 'vitest'
import { DataFolder } from '../src/app/dataFolder'
import { SettingsStore } from '../src/app/settings'
import { memoryKeyValue, type KeyValueStore } from '../src/app/storage/idb'
import { MemoryFileStore } from '../src/app/storage/memory'

const handle = (name: string, delayMs = 0) => ({
  name,
  queryPermission: async () => {
    await new Promise((resolve) => setTimeout(resolve, delayMs))
    return 'granted'
  },
  getDirectoryHandle: async () => ({}),
})

describe('data folder', () => {
  it('stays on the new folder if a check of the old one is still running', async () => {
    const values = new Map<string, unknown>([['folder', handle('a', 20)]])
    // Handles cannot be cloned in a test.
    const kv: KeyValueStore = {
      ...memoryKeyValue(),
      get: async (key) => values.get(key),
      set: async (key, value) => void values.set(key, value),
    }
    const settings = new SettingsStore(kv, () => undefined)
    settings.values.dataMode = 'folder'
    const folder = new DataFolder(new MemoryFileStore(), settings, kv, () => undefined)
    Object.assign(globalThis, { showDirectoryPicker: async () => handle('b') })
    const checking = folder.check()
    await Promise.all([checking, folder.choose()])
    expect(folder.state.value).toMatchObject({ status: 'ready', mode: 'folder', name: 'b' })
    Object.assign(globalThis, { showDirectoryPicker: undefined })
  })
})
