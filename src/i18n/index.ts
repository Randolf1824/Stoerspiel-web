// SPDX-License-Identifier: GPL-3.0-or-later
// Texts of the Android app (de.json, en.json, generated) plus the ones only the web needs (SPEC 3, 6.10).
import { readonly, ref } from 'vue'
import de from './de.json'
import en from './en.json'
import webDe from './web.de.json'
import webEn from './web.en.json'

export type Locale = 'de' | 'en'
export type LanguagePreference = 'system' | Locale

type Plural = Partial<Record<Intl.LDMLPluralRule, string>>
type Messages = Record<string, string | Plural>

const MESSAGES: Record<Locale, Messages> = { de: { ...de, ...webDe }, en: { ...en, ...webEn } }

export function resolveLanguage(preference: LanguagePreference, systemLanguages: readonly string[]): Locale {
  if (preference !== 'system') return preference
  return systemLanguages[0]?.toLowerCase().split('-')[0] === 'de' ? 'de' : 'en'
}

function systemLanguages(): readonly string[] {
  return typeof navigator === 'undefined' ? [] : navigator.languages
}

const current = ref<Locale>('en')
let preference: LanguagePreference = 'system'

export const locale = readonly(current)

export function setLocale(next: LanguagePreference): void {
  preference = next
  current.value = resolveLanguage(next, systemLanguages())
  if (typeof document !== 'undefined') document.documentElement.lang = current.value
}

setLocale('system')
if (typeof window !== 'undefined') window.addEventListener('languagechange', () => setLocale(preference))

/** Android placeholders: %s, %d, %1$s, %2$d. */
export function format(pattern: string, args: readonly (string | number)[]): string {
  let next = 0
  return pattern.replace(/%(?:(\d+)\$)?[sd]/g, (match, position: string | undefined) => {
    const value = args[position === undefined ? next++ : Number(position) - 1]
    return value === undefined ? match : String(value)
  })
}

function message(key: string): string | Plural | undefined {
  return MESSAGES[current.value][key] ?? MESSAGES.en[key]
}

export function t(key: string, ...args: (string | number)[]): string {
  const found = message(key)
  return typeof found === 'string' ? format(found, args) : key
}

/** A plural text; without args the count fills the placeholder. */
export function tn(key: string, count: number, ...args: (string | number)[]): string {
  const found = message(key)
  if (typeof found !== 'object') return key
  const pattern = found[new Intl.PluralRules(current.value).select(count)] ?? found.other
  return pattern === undefined ? key : format(pattern, args.length > 0 ? args : [count])
}
