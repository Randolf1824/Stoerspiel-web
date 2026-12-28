// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 4.11, 6.1-6.4: the logic of the library screen and the two editors.
import { beforeEach, describe, expect, it } from 'vitest'
import { dragGap, dragShift, dragTarget, moved, scrollStep } from '../src/app/pages/library/dragOrder'
import { sameValue } from '../src/app/pages/library/equal'
import { errorMessage, fileMessage } from '../src/app/pages/library/errorTexts'
import { brokenRows } from '../src/app/pages/library/rows'
import { setLocale } from '../src/i18n'

beforeEach(() => setLocale('de'))

describe('drag and drop order (SPEC 6.4)', () => {
  const heights = [60, 100, 60, 60]

  it('passes a neighbour once the dragged row covers more than half of it', () => {
    expect(dragTarget(heights, 0, 50)).toBe(0)
    expect(dragTarget(heights, 0, 51)).toBe(1)
    expect(dragTarget(heights, 0, 131)).toBe(2)
    expect(dragTarget(heights, 3, -31)).toBe(2)
    expect(dragTarget(heights, 3, -30)).toBe(3)
  })

  it('stays inside the list', () => {
    expect(dragTarget(heights, 0, 5000)).toBe(3)
    expect(dragTarget(heights, 3, -5000)).toBe(0)
  })

  it('moves the rows between out of the way by the height of the dragged one', () => {
    expect([0, 1, 2, 3].map((i) => dragShift(heights, 0, 2, i))).toEqual([0, -60, -60, 0])
    expect([0, 1, 2, 3].map((i) => dragShift(heights, 3, 1, i))).toEqual([0, 60, 60, 0])
  })

  it('knows where the dragged row would land', () => {
    expect(dragGap(heights, 0, 2)).toBe(160)
    expect(dragGap(heights, 3, 1)).toBe(-160)
    expect(dragGap(heights, 2, 2)).toBe(0)
  })

  it('puts an element at another place', () => {
    expect(moved(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moved(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
  })

  it('scrolls only towards the edge dragged to, and only while the list reaches beyond it', () => {
    const area = { top: 100, bottom: 700 }
    const long = { top: -200, bottom: 1200 }
    expect(scrollStep(area, long, 690, 400)).toBe(8)
    expect(scrollStep(area, long, 110, 400)).toBe(-8)
    // picked up close to the edge and pulled away from it
    expect(scrollStep(area, long, 650, 690)).toBe(0)
    // the end of the list is in view
    expect(scrollStep(area, { top: 200, bottom: 703 }, 690, 400)).toBe(3)
    expect(scrollStep(area, { top: 200, bottom: 600 }, 690, 400)).toBe(0)
  })
})

describe('unsaved changes', () => {
  it('compares by value, whatever the order of the keys', () => {
    expect(sameValue({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 })).toBe(true)
    expect(sameValue({ a: 1 }, { a: 1, b: undefined })).toBe(true)
    expect(sameValue([1, 2], [2, 1])).toBe(false)
    expect(sameValue([], [1])).toBe(false)
    expect(sameValue(new Map([['x', { l: true }]]), new Map([['x', { l: true }]]))).toBe(true)
    expect(sameValue(new Map([['x', 1]]), new Map())).toBe(false)
  })
})

describe('error texts (SPEC 4.11)', () => {
  it('fills the arguments into the text of a code', () => {
    expect(errorMessage('string.length', { min: '1', max: '80' })).toContain('80')
    expect(fileMessage('schema.missing_field', { field: 'name' })).toContain('name')
    expect(fileMessage('security.too_large', { limit: '65536' })).toContain('64')
    expect(fileMessage('schema.wrong_type', { expected: 'array' })).not.toContain('array')
  })

  it('shows an unknown code as it is', () => {
    expect(errorMessage('x.unknown', {})).toContain('x.unknown')
  })

  it('has a text for the editor codes', () => {
    for (const code of ['id.taken', 'name.taken', 'id.invalid', 'string.blank', 'duration.syntax']) {
      expect(errorMessage(code, {})).not.toContain('error_')
      expect(errorMessage(code, {})).not.toContain(code)
    }
  })
})

describe('broken files (SPEC 4.8, 6.1)', () => {
  const issue = (code: string, line: number, severity: 'error' | 'warning' = 'error') =>
    ({ code, path: 'name', severity, args: {}, line, column: 3 })

  it('names the first error by position and counts the others', () => {
    const rows = brokenRows([{
      status: 'invalid', fileName: 'a.json', lastModified: 0,
      issues: [issue('string.blank', 7), issue('json.null_forbidden', 2), issue('schema.unknown_field', 1, 'warning')],
    }])
    expect(rows).toHaveLength(1)
    expect(rows[0]!.lines[1]).toContain('json.null_forbidden')
    expect(rows[0]!.lines[1]).toContain('name')
    expect(rows[0]!.lines[2]).toContain('1')
  })

  it('leaves out valid files and masks names', () => {
    const override = String.fromCodePoint(0x202e)
    const rows = brokenRows([{ status: 'unreadable', fileName: `a${override}b.json`, lastModified: 0 }])
    expect(rows[0]!.fileName).not.toContain(override)
    expect(rows[0]!.lines).toHaveLength(1)
  })
})
