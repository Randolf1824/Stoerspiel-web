// SPDX-License-Identifier: GPL-3.0-or-later
// Training logs as large as SPEC 4.9 allows. They are built here, because they are too large for testdata.
import { describe, expect, it } from 'vitest'
import { emit } from '../src/core/json/emitter'
import type { History, HistoryEntry, HistoryExercise } from '../src/core/model'
import { importDocument, maxBytes } from '../src/core/security/safeImporter'

const time = '2026-10-21T18:05:00+02:00'
const exercise: HistoryExercise = { id: 'a', name: 'A', active: 60, skipped: false }
const history = (count: number, note?: string, exercises: HistoryExercise[] = [exercise]): History => ({
  kind: 'history',
  exportedAt: time,
  entries: Array.from({ length: count }, (_, i): HistoryEntry => ({
    uuid: `3f1c2a9e-7b4d-4e21-9c0a-${String(i).padStart(12, '0')}`,
    startedAt: time, planId: 'p', planName: 'P', totalDuration: 60, aborted: false,
    ...(note === undefined ? {} : { note }),
    exercises,
  })),
})
const bytes = (log: History) => new TextEncoder().encode(emit(log))

function read(input: Uint8Array) {
  expect(input.length).toBeLessThanOrEqual(maxBytes('history'))
  return importDocument(input, 'history')
}
const issues = (input: Uint8Array) => {
  const result = read(input)
  return result.ok ? [] : result.issues
}
const flood = (entries: string) => new TextEncoder().encode(
  `{"format":1,"kind":"history","exported_at":"${time}","entries":${entries}}`)
/** `[item,item,…]` as often as it fits into the limit. */
const filled = (item: string) =>
  `[${`${item},`.repeat(Math.floor((maxBytes('history') - 200) / (item.length + 1)))}${item}]`

describe('large training logs', () => {
  it('reads the largest log and writes it back unchanged', () => {
    const room = maxBytes('history') - bytes(history(10_000, 'n')).length
    const largest = history(10_000, 'n'.repeat(1 + Math.floor(room / 10_000)))
    const input = bytes(largest)
    expect(maxBytes('history') - input.length).toBeLessThan(10_000)

    const result = read(input)
    if (!result.ok) throw new Error(JSON.stringify(result.issues.slice(0, 3)))
    expect(result.warnings).toEqual([])
    const document = result.document as History
    expect(document.entries).toHaveLength(10_000)
    expect(document).toEqual(largest)
    expect(Buffer.from(bytes(document)).equals(Buffer.from(input))).toBe(true)
  }, 30_000)

  it('rejects one entry too many', () => {
    expect(issues(bytes(history(10_001)))).toMatchObject([
      { code: 'security.too_many', path: 'entries', args: { limit: '10000' } },
    ])
  }, 30_000)

  it('allows 100 exercises in a training and not one more', () => {
    expect(issues(bytes(history(1, undefined, Array(100).fill(exercise))))).toEqual([])
    expect(issues(bytes(history(1, undefined, Array(101).fill(exercise))))).toMatchObject([
      { code: 'security.too_many', path: 'entries[0].exercises', args: { limit: '100' } },
    ])
  })

  it.each(['{}', '0', '[]', '{"":0}'])('survives a flood of %s', (item) => {
    expect(issues(flood(filled(item))).map((issue) => issue.code)).toEqual(['security.too_many'])
  }, 30_000)

  it('keeps 1000 errors of millions', () => {
    const exercises = `[${Array(100).fill('{}').join(',')}]`
    const entries = `[${Array(10_000).fill(`{"exercises":${exercises}}`).join(',')}]`
    expect(issues(flood(entries))).toHaveLength(1000)
  }, 30_000)

  it('does not lose an error behind a flood of warnings', () => {
    const unknown = Array.from({ length: 300_000 }, (_, i) => `"x${i}":0,`).join('')
    const accepted = read(new TextEncoder().encode(
      `{"format":1,"kind":"history",${unknown}"exported_at":"${time}","entries":[]}`))
    expect(accepted.ok && accepted.warnings).toHaveLength(1000)

    const rejected = issues(flood(`[{${unknown}"uuid":"x"},{"uuid":"y"}]`))
    const errors = rejected.filter((issue) => issue.severity === 'error')
    expect(errors.filter((issue) => issue.code === 'uuid.invalid')).toHaveLength(2)
    expect(rejected.length - errors.length).toBe(1000)
  }, 30_000)
})
