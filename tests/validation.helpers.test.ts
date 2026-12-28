// SPDX-License-Identifier: GPL-3.0-or-later
// Ids (SPEC 4.1), ball numbers (SPEC 4.5) and schema details that testdata does not cover (SPEC 4.8).
import { describe, expect, it } from 'vitest'
import { balls, withBalls } from '../src/core/balls'
import { isValidId, isValidUuid } from '../src/core/ids'
import type { Arrow, DocumentKind } from '../src/core/model'
import { importDocument } from '../src/core/security/safeImporter'

const run = (text: string, kind: DocumentKind) => importDocument(new TextEncoder().encode(text), kind)
const codes = (text: string, kind: DocumentKind) => {
  const result = run(text, kind)
  return (result.ok ? result.warnings : result.issues).map((issue) => `${issue.code} ${issue.path}`).sort()
}
const base = '"format":1,"kind":"exercise","id":"x","name":"X","category":"warmup","duration":"1m"'
const arrow: Arrow = { from: { x: 0, y: 0 }, to: { x: 1, y: 1 }, spin: [], bend: 0, both: false, times: 1, also: [] }

describe('ids', () => {
  it('follows the rule', () => {
    for (const id of ['a', '0', 'grundlagen-45-min', 'a'.repeat(64)]) expect(isValidId(id)).toBe(true)
    for (const id of ['', 'A', 'a-', '-a', 'a--b', 'a.json', 'a/b', '..', 'ä', 'a ', 'a\n', 'a'.repeat(65)]) {
      expect(isValidId(id)).toBe(false)
    }
    expect(isValidUuid('3f1c2a9e-7b4d-4e21-9c0a-1d2e3f4a5b6c')).toBe(true)
    expect(isValidUuid('3F1C2A9E-7B4D-4E21-9C0A-1D2E3F4A5B6C')).toBe(false)
    expect(isValidUuid('3f1c2a9e-7b4d-1e21-9c0a-1d2e3f4a5b6c')).toBe(false)
  })
})

describe('balls', () => {
  it('lists the numbers of an arrow', () => {
    expect(balls(arrow)).toEqual([])
    expect(balls({ ...arrow, n: 3, times: 2 })).toEqual([3, 4])
    expect(balls({ ...arrow, n: 98, times: 5 })).toEqual([98, 99])
    expect(balls({ ...arrow, n: 10, also: [2, 10] })).toEqual([2, 10])
  })

  it('stores numbers in a row as times', () => {
    expect(withBalls(arrow, [4, 3, 3])).toMatchObject({ n: 3, times: 2, also: [] })
    expect(withBalls(arrow, [11, 2])).toMatchObject({ n: 2, times: 1, also: [11] })
    const cleared = withBalls({ ...arrow, n: 1, times: 3, also: [7] }, [])
    expect(cleared.n).toBeUndefined()
    expect(cleared).toMatchObject({ times: 3, also: [] })
  })
})

describe('schema', () => {
  it('treats prototype names as ordinary text', () => {
    expect(codes(`{${base},"__proto__":{"a":1},"constructor":1,"toString":1}`, 'exercise')).toEqual([
      'schema.unknown_field __proto__', 'schema.unknown_field constructor', 'schema.unknown_field toString'])
    expect(codes(`{${base},"language":"toString"}`, 'exercise')).toEqual(['value.unknown_enum language'])
    expect(codes('{"format":1,"kind":"schedule","days":{"__proto__":"a","constructor":"b"}}', 'schedule'))
      .toEqual(['schedule.unknown_day days.__proto__', 'schedule.unknown_day days.constructor'])
    expect(({} as { a?: number }).a).toBeUndefined()
  })

  it('masks input text in paths and arguments', () => {
    const result = run(`{${base},"a\u{202e}b":1}`, 'exercise')
    const shown = 'a\\' + 'u202Eb'
    expect(result.ok && result.warnings[0]).toMatchObject({ path: shown, args: { field: shown } })
  })

  it('counts lengths in code points and uses White_Space', () => {
    const named = (name: string) => codes(`{${base.replace('"X"', JSON.stringify(name))}}`, 'exercise')
    expect(named('😀'.repeat(80))).toEqual([])
    expect(named('😀'.repeat(81))).toEqual(['string.length name'])
    expect(named('\u{3000} \u{2028}')).toEqual(['string.blank name'])
    expect(named('\u{feff}')).toEqual([])
    expect(named('')).toEqual(['string.length name'])
  })

  it('keeps at most 1000 issues of each severity', () => {
    const fields = Array.from({ length: 1500 }, (_, i) => `"f${i}":1`).join(',')
    const result = run(`{${base},${fields},"language":"x"}`, 'exercise')
    expect(result.ok).toBe(false)
    expect(!result.ok && result.issues.length).toBe(1001)
  })

  it('drops an empty diagram and description', () => {
    const result = run(`{${base},"description":"","diagram":{"players":{},"arrows":[]}}`, 'exercise')
    expect(result.ok && Object.keys(result.document)).not.toContain('diagram')
    expect(result.ok && Object.keys(result.document)).not.toContain('description')
  })
})
