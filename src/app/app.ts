// SPDX-License-Identifier: GPL-3.0-or-later
// Puts the app together (the AppContainer of Android). Pages reach everything through useApp().
import { shallowRef, watch } from 'vue'
import { setLocale, t } from '../i18n'
import { showSnackbar } from '../ui/snackbar'
import { DataFolder } from './dataFolder'
import { HistoryRepository } from './history/repository'
import { ImportSession } from './importing/session'
import { LeftHandedStore } from './leftHanded'
import { LibraryRepository } from './library/repository'
import { LibraryService } from './library/service'
import { PendingTraining } from './result'
import { SessionStore } from './session/sessionStore'
import { SettingsStore } from './settings'
import { starterDocuments } from './starter'
import { StarterOffer } from './starterOffer'
import { idbKeyValue, openDatabase } from './storage/idb'
import { IdbFileStore } from './storage/idbStore'
import { webLock, type AcquireLock } from './training/lock'
import { updateMediaSession } from './training/mediaSession'
import { TrainingSession } from './training/session'
import { ToneScheduler, WebAudioOutput, type TrainingAudio } from './training/tones'
import { ScreenWakeLock } from './wakeLock'

export interface AppOptions {
  database?: IDBDatabase
  audio?: TrainingAudio
  lock?: AcquireLock
}

export type App = Awaited<ReturnType<typeof createStoerspiel>>

export async function createStoerspiel(options: AppOptions = {}) {
  const database = options.database ?? (await openDatabase())
  // Other tabs read again what this one has changed.
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('stoerspiel')
  const tell = (what: 'library' | 'history' | 'session' | 'settings') => () => channel?.postMessage(what)

  const kv = idbKeyValue(database)
  const settings = new SettingsStore(kv, setLocale, tell('settings'))
  await settings.load()
  const leftHanded = new LeftHandedStore(kv, tell('settings'))
  const history = new HistoryRepository(database, tell('history'))
  const sessions = new SessionStore(kv, (uuid) => history.exists(uuid), tell('session'))
  const browser = new IdbFileStore(database)
  const library = new LibraryService(new LibraryRepository(browser), leftHanded, tell('library'))
  const dataFolder = new DataFolder(browser, settings, kv, (store) => {
    library.use(new LibraryRepository(store))
    void library.refresh()
  })
  const starter = new StarterOffer(library, settings, starterDocuments)
  const imports = new ImportSession(() => library.repository, library.state, starterDocuments, () => {
    tell('library')()
    showSnackbar(t('import_done'))
  })
  const audio = options.audio ?? new ToneScheduler(new WebAudioOutput(), () => performance.now())
  const training = new TrainingSession({
    sessions,
    settings,
    leftHanded,
    library: async () => {
      if (!library.repository.library) await library.refresh()
      return library.repository.library
    },
    audio,
    lock: options.lock ?? webLock,
    busy: () => showSnackbar(t('web_training_other_tab'), { error: true }),
  })
  const result = new PendingTraining(sessions, history)
  /** false until the first read of everything is over */
  const ready = shallowRef(false)

  /** the day, for "Today" (SPEC 6.0) */
  const today = shallowRef(new Date())

  const screen = new ScreenWakeLock()
  watch(
    () => training.view.value !== null && sessions.result.value.status !== 'waiting' && settings.values.keepScreenOn,
    (on) => screen.set(on),
  )
  // The view changes ten times a second; the media controls only need these.
  watch(
    () => {
      const view = training.view.value
      return view && [view.exercise?.id, view.number, view.player, view.paused].join()
    },
    () => updateMediaSession(training.view.value, training),
  )

  /** Also whenever the app becomes visible again (SPEC 5.1, 6.0). */
  async function refresh(): Promise<void> {
    if (new Date().toDateString() !== today.value.toDateString()) today.value = new Date()
    training.wake()
    await dataFolder.check()
    if (dataFolder.state.value.status === 'ready') await library.refresh()
    await training.refreshInterrupted()
    await starter.check()
  }

  async function start(): Promise<void> {
    await Promise.all([leftHanded.load(), history.load()])
    await sessions.load()
    await refresh()
    ready.value = true
    // The log and the settings only exist here, so the browser is asked to keep them (SPEC 11.2).
    void globalThis.navigator?.storage?.persist?.().catch(() => undefined)
  }

  if (channel) {
    channel.onmessage = async ({ data }) => {
      if (data === 'library') await library.refresh()
      if (data === 'settings') await Promise.all([settings.load(), leftHanded.load()])
      if (data === 'history') await history.load()
      if (data === 'session') {
        await sessions.load()
        await training.refreshInterrupted()
      }
    }
  }

  return { today, settings, leftHanded, history, sessions, library, dataFolder, starter,
    imports, training, result, ready,
    refresh, start }
}

let current: App | null = null

export function provideApp(app: App): void {
  current = app
}

export function useApp(): App {
  if (!current) throw new Error('the app is not set up')
  return current
}
