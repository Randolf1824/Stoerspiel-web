// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 3, 6.10: German or English, "as the system" falls back to English.
import { describe, expect, it } from 'vitest'
import { format, locale, resolveLanguage, setLocale, t, tn } from '../src/i18n'

describe('i18n', () => {
  it('follows the first system language and falls back to English', () => {
    expect(resolveLanguage('system', ['de-AT', 'en'])).toBe('de')
    expect(resolveLanguage('system', ['fr-FR', 'de'])).toBe('en')
    expect(resolveLanguage('system', [])).toBe('en')
    expect(resolveLanguage('de', ['en'])).toBe('de')
  })

  it('switches the texts', () => {
    setLocale('de')
    expect(locale.value).toBe('de')
    expect(t('nav_today')).toBe('Heute')
    setLocale('en')
    expect(t('nav_today')).toBe('Today')
  })

  it('fills Android placeholders once', () => {
    expect(format('%2$s and %1$d', [3, 'x'])).toBe('x and 3')
    expect(format('%s, %d', ['%d', 2])).toBe('%d, 2')
    expect(format('100 % %1$s', ['a'])).toBe('100 % a')
  })

  it('chooses plural forms', () => {
    setLocale('de')
    expect(tn('library_exercise_count', 1, 1)).toBe('1 Übung')
    expect(tn('library_exercise_count', 2)).toBe('2 Übungen')
  })

  it('returns the key of an unknown text', () => {
    expect(t('no_such_text')).toBe('no_such_text')
  })
})
