// SPDX-License-Identifier: GPL-3.0-or-later
// Duration strings, SPEC 4.2 and the history range of SPEC 5.3.
import { describe, expect, it } from 'vitest'
import { formatDuration, parseDuration } from '../src/core/duration'

const both = ['training', 'history'] as const

describe('parseDuration', () => {
  it.each([['30s', 30], ['3m', 180], ['1m30s', 90], ['1m59s', 119], ['59m59s', 3599], ['90s', 90], ['3600s', 3600],
    ['5s', 5], ['60m', 3600]] as const)('parses %s', (text, seconds) => {
    expect(parseDuration(text, 'training')).toEqual({ ok: true, seconds })
  })

  it.each(['', 's', 'm', '30', '1m30', '30s1m', '1m1m', '1h', '30S', ' 30s', '30s ', '30s\n', '1m 30s', '+30s',
    '-30s', '1.5m', '1e2s', '٣٠s', '３０s', '05s', '00s', '1m05s', '01m5s', '0m30s', '1m0s', '1m60s', '1m90s',
    '99999999999999999999m99s'])('rejects the notation %j', (text) => {
    for (const range of both) expect(parseDuration(text, range)).toEqual({ ok: false, error: 'syntax' })
  })

  it('applies the training range', () => {
    for (const text of ['0s', '0m', '4s', '61m', '60m1s', '3601s']) {
      expect(parseDuration(text, 'training')).toEqual({ ok: false, error: 'range' })
    }
  })

  it('applies the history range', () => {
    for (const [text, seconds] of [['0s', 0], ['4s', 4], ['1440m', 86400], ['86400s', 86400]] as const) {
      expect(parseDuration(text, 'history')).toEqual({ ok: true, seconds })
    }
    for (const text of ['1440m1s', '1441m', '86401s']) {
      expect(parseDuration(text, 'history')).toEqual({ ok: false, error: 'range' })
    }
  })

  it('reports huge numbers as out of range', () => {
    for (const text of ['4294967301s', '18446744073709551621s', '99999999999999999999999999m1s',
      `${'9'.repeat(65_536)}s`]) {
      for (const range of both) expect(parseDuration(text, range)).toEqual({ ok: false, error: 'range' })
    }
  })
})

describe('formatDuration', () => {
  it.each([[0, '0s'], [5, '5s'], [59, '59s'], [60, '1m'], [61, '1m1s'], [90, '1m30s'], [3600, '60m'],
    [86400, '1440m']] as const)('formats %i as %s', (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text)
  })

  it('refuses negative and fractional values', () => {
    expect(() => formatDuration(-1)).toThrow()
    expect(() => formatDuration(1.5)).toThrow()
  })

  it('round trips the training range', () => {
    for (let seconds = 5; seconds <= 3600; seconds++) {
      expect(parseDuration(formatDuration(seconds), 'training')).toEqual({ ok: true, seconds })
    }
  })
})
