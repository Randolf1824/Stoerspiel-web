// SPDX-License-Identifier: GPL-3.0-or-later
// Settings (SPEC 5.4). Theme and language are mirrored into localStorage, so that public/theme-init.js can apply
// them before the first paint.
import { reactive, watch } from 'vue'
import { decodeSounds, encodeSounds, type Sounds } from '../core/audio/tones'
import type { LanguagePreference } from '../i18n'
import type { KeyValueStore } from './storage/idb'

export type Appearance = 'system' | 'light' | 'dark'
export const COUNTDOWN_RANGE = { min: 3, max: 30 } as const

export interface Settings {
  appearance: Appearance
  language: LanguagePreference
  countdownOn: boolean
  countdownSeconds: number
  warning: boolean
  keepScreenOn: boolean
  sounds: Sounds
  starterOffered: boolean
  /** the hint about locked phones and closed tabs was shown (SPEC 11.3) */
  trainingHintShown: boolean
  /** where exercises and plans are kept (SPEC 11.2) */
  dataMode: 'browser' | 'folder'
}

export const defaultSettings = (): Settings => ({
  appearance: 'system',
  language: 'system',
  countdownOn: true,
  countdownSeconds: 5,
  warning: true,
  keepScreenOn: true,
  sounds: {},
  starterOffered: false,
  trainingHintShown: false,
  dataMode: 'browser',
})

export const countdownOf = (settings: Settings): number | null =>
  settings.countdownOn ? settings.countdownSeconds : null

const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.find((o) => o === value) ?? fallback
const flag = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback)

/** What is stored is checked like any data; what is wrong falls back to its default. */
export function readSettings(stored: unknown): Settings {
  const v = (typeof stored === 'object' && stored !== null ? stored : {}) as Partial<Record<keyof Settings, unknown>>
  const d = defaultSettings()
  const seconds = Number.isInteger(v.countdownSeconds) ? (v.countdownSeconds as number) : d.countdownSeconds
  return {
    appearance: oneOf(v.appearance, ['system', 'light', 'dark'], d.appearance),
    language: oneOf(v.language, ['system', 'de', 'en'], d.language),
    countdownOn: flag(v.countdownOn, d.countdownOn),
    countdownSeconds: Math.min(Math.max(seconds, COUNTDOWN_RANGE.min), COUNTDOWN_RANGE.max),
    warning: flag(v.warning, d.warning),
    keepScreenOn: flag(v.keepScreenOn, d.keepScreenOn),
    sounds: decodeSounds(Array.isArray(v.sounds) ? v.sounds : []),
    starterOffered: flag(v.starterOffered, d.starterOffered),
    trainingHintShown: flag(v.trainingHintShown, d.trainingHintShown),
    dataMode: oneOf(v.dataMode, ['browser', 'folder'], d.dataMode),
  }
}

export const THEME_KEY = 'stoerspiel.theme'
export const LANGUAGE_KEY = 'stoerspiel.language'
/** the values of --c-bg in theme.css, for the bars of the browser */
export const THEME_COLOR = { light: '#ededea', dark: '#0b0b0b' } as const

export function applyAppearance(appearance: Appearance): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (appearance === 'system') delete root.dataset.theme
  else root.dataset.theme = appearance
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const own = meta.media.includes('dark') ? 'dark' : 'light'
    meta.content = THEME_COLOR[appearance === 'system' ? own : appearance]
  }
}

export class SettingsStore {
  /** reactive; change it only with `update` */
  readonly values: Settings = reactive(defaultSettings())

  constructor(
    private readonly kv: KeyValueStore,
    private readonly setLocale: (language: LanguagePreference) => void,
    private readonly changed: () => void = () => undefined,
  ) {
    watch(() => this.values.appearance, (value) => this.mirror(THEME_KEY, value, applyAppearance), { flush: 'sync' })
    watch(() => this.values.language, (value) => this.mirror(LANGUAGE_KEY, value, this.setLocale), { flush: 'sync' })
  }

  async load(): Promise<void> {
    Object.assign(this.values, readSettings(await this.kv.get('settings').catch(() => undefined)))
    applyAppearance(this.values.appearance)
    this.setLocale(this.values.language)
  }

  async update(change: Partial<Settings>): Promise<void> {
    const sounds = encodeSounds(change.sounds ?? this.values.sounds)
    const next = { ...this.values, ...change, sounds }
    Object.assign(this.values, readSettings(next))
    await this.kv.set('settings', { ...this.values, sounds: encodeSounds(this.values.sounds) }).catch(() => undefined)
    this.changed()
  }

  private mirror<T extends string>(key: string, value: T, apply: (value: T) => void): void {
    try {
      globalThis.localStorage?.setItem(key, value)
    } catch {
      // Without it the first picture follows the system.
    }
    apply(value)
  }
}
