// SPDX-License-Identifier: GPL-3.0-or-later
// The one timestamp notation of SPEC 5.3.
import { describe, expect, it } from 'vitest'
import { formatTimestamp, isValidTimestamp, timestampOf } from '../src/core/timestamp'

describe('timestamps', () => {
  it.each(['2026-10-21T18:05:00+02:00', '2026-10-21T18:05:07+00:00', '2026-01-01T00:00:00-03:30',
    '2028-02-29T23:59:59-18:00', '2000-02-29T00:00:00+18:00', '1900-01-01T00:00:00+18:00',
    '9999-12-31T23:59:59-18:00', '2026-10-21T18:05:00-00:30', '2026-10-21T18:05:00+17:59'])('accepts %s', (text) => {
    expect(isValidTimestamp(text)).toBe(true)
  })

  it.each(['', '2026-10-21', '2026-10-21T18:05+02:00', '2026-10-21T18:05:00Z', '2026-10-21T18:05:00-00:00',
    '2026-10-21T18:05:00.0+02:00', '2026-10-21T18:05:00+02', '2026-10-21T18:05:00+18:01',
    '2026-10-21T18:05:00-19:00', '2026-10-21T18:05:00+02:60', '2026-10-21T18:05:60+02:00',
    '2026-10-21T24:00:00+02:00', '2026-02-29T18:05:00+02:00', '1900-02-29T18:05:00+02:00',
    '2026-04-31T18:05:00+02:00', '1899-12-31T23:59:59+00:00', '10000-01-01T00:00:00+00:00',
    ' 2026-10-21T18:05:00+02:00', '2026-10-21T18:05:00+02:00\n'])('rejects %j', (text) => {
    expect(isValidTimestamp(text)).toBe(false)
  })

  it('writes the local time of an offset without fractions', () => {
    const instant = Date.UTC(2026, 9, 21, 16, 5, 7, 999)
    expect(formatTimestamp(instant, 120)).toBe('2026-10-21T18:05:07+02:00')
    expect(formatTimestamp(instant, 0)).toBe('2026-10-21T16:05:07+00:00')
    expect(formatTimestamp(instant, -210)).toBe('2026-10-21T12:35:07-03:30')
    expect(formatTimestamp(instant, -0)).toBe('2026-10-21T16:05:07+00:00')
    expect(() => formatTimestamp(Date.UTC(1899, 0, 1), 0)).toThrow()
  })

  it('takes the offset of the device', () => {
    const date = new Date(2026, 9, 21, 18, 5, 0)
    const text = timestampOf(date)
    expect(isValidTimestamp(text)).toBe(true)
    expect(text.startsWith('2026-10-21T18:05:00')).toBe(true)
    expect(Date.parse(text)).toBe(date.getTime())
  })
})
