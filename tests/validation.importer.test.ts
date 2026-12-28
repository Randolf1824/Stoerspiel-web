// SPDX-License-Identifier: GPL-3.0-or-later
// The single way in for data from outside (SPEC 4.9), including the cases too large for testdata.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { emit } from '../src/core/json/emitter'
import { DOCUMENT_KINDS, type DocumentKind, type Exercise, type Plan } from '../src/core/model'
import { importDocument, importShared, maxBytes } from '../src/core/security/safeImporter'

const utf8 = (text: string) => new TextEncoder().encode(text)
const codes = (result: ReturnType<typeof importDocument>) => (result.ok ? [] : result.issues.map((i) => i.code))
const exercise =
  '{"format":1,"kind":"exercise","id":"a","name":"A","category":"warmup","duration":"1m"}'
const history = (entries: string) =>
  `{"format":1,"kind":"history","exported_at":"2026-10-22T19:30:00+02:00","entries":[${entries}]}`
const training = (exercises: string) =>
  '{"uuid":"3f1c2a9e-7b4d-4e21-9c0a-1d2e3f4a5b6c","started_at":"2026-10-21T18:05:00+02:00","plan_id":"p",' +
  `"plan_name":"P","total_duration":"0s","aborted":false,"exercises":[${exercises}]}`

describe('size limits', () => {
  const limits: Record<DocumentKind, number> = {
    exercise: 65536, plan: 65536, schedule: 4096, bundle: 524288, history: 5 * 1024 * 1024,
  }

  it.each(DOCUMENT_KINDS)('allows %s exactly at the limit and not one byte more', (kind) => {
    expect(maxBytes(kind)).toBe(limits[kind])
    const at = new Uint8Array(limits[kind] + 1).fill(0x20)
    at.set([0xef, 0xbb, 0xbf, 0x7b, 0x7d])
    expect(codes(importDocument(at.subarray(0, limits[kind]), kind))).toEqual(['schema.missing_field'])
    const result = importDocument(at, kind)
    expect(!result.ok && result.issues).toEqual([{
      code: 'security.too_large', path: '', severity: 'error', args: { limit: String(limits[kind]) },
    }])
  })

  it('reads a full log of exactly 5 MB', () => {
    const text = history(training('{"id":"x","name":"X","active":"0s","skipped":false}'))
    const bytes = new Uint8Array(maxBytes('history')).fill(0x20)
    bytes.set(utf8(text))
    expect(importDocument(bytes, 'history').ok).toBe(true)
  })
})

describe('history lists over the limit', () => {
  it('does not look into over a million entries', () => {
    const bytes = utf8(history('1,'.repeat(1_200_000) + '1'))
    expect(codes(importDocument(bytes, 'history'))).toEqual(['security.too_many'])
  }, 2000)

  it('does not look into too many exercises', () => {
    const bytes = utf8(history(training('1,'.repeat(100) + '1')))
    expect(codes(importDocument(bytes, 'history'))).toEqual(['security.too_many'])
  })

  it('survives 5 MB of small objects', () => {
    const bytes = utf8(history('{},'.repeat(1_700_000) + '{}'))
    expect(codes(importDocument(bytes, 'history'))).toEqual(['security.too_many'])
  }, 4000)
})

describe('importShared', () => {
  const read = (text: string) => importShared(utf8(text))

  it('takes one exercise or a bundle', () => {
    const single = read(exercise)
    expect(single.ok && single.document.kind).toBe('exercise')
    const bundle = read('{"format":1,"kind":"bundle","plan":{"id":"p","name":"P","entries":[{"exercise":"a"}]},' +
      `"exercises":[${exercise.replace('"format":1,"kind":"exercise",', '')}]}`)
    expect(bundle.ok && bundle.document.kind).toBe('bundle')
  })

  it('refuses everything else', () => {
    for (const kind of ['plan', 'schedule', 'history']) {
      const result = read(`{"format":1,"kind":"${kind}"}`)
      expect(!result.ok && result.issues[0]).toMatchObject({
        code: 'schema.wrong_kind', args: { expected: 'bundle', found: kind },
      })
    }
    expect(codes(read('{"format":1}'))).toEqual(['schema.missing_field'])
    expect(codes(read('[]'))).toEqual(['json.root_not_object'])
  })

  it('applies the limit of an exercise file to an exercise', () => {
    expect(codes(read(exercise + ' '.repeat(65536)))).toEqual(['security.too_large'])
    expect(codes(read(exercise + ' '.repeat(524288)))).toEqual(['security.too_large'])
  })
})

describe('writing what was read', () => {
  it('drops unknown fields', () => {
    const result = importDocument(utf8(exercise.replace('}', ',"script":"rm"}')), 'exercise')
    expect(result.ok && result.warnings.map((w) => w.code)).toEqual(['schema.unknown_field'])
    expect(result.ok && emit(result.document)).not.toContain('script')
  })

  it('can read back the largest exercise it writes', () => {
    const point = { x: -250, y: -400 }
    const document: Exercise = {
      kind: 'exercise', id: 'a'.repeat(64), name: '😀'.repeat(80), category: 'serve_return', duration: 3599,
      playStyles: ['attacker', 'defender'], rubbers: ['anti'], playerSwitch: true, language: 'de',
      description: '😀'.repeat(2000),
      diagram: {
        strokes: [],
        arrows: Array.from({ length: 50 }, () => ({
          from: point, to: point, n: 99, hand: 'bh' as const, stroke: 'defense' as const,
          spin: ['back' as const, 'side' as const], bend: -100, both: true, times: 10, also: [1, 2, 3],
        })),
        markers: Array.from({ length: 50 }, () => ({ pos: point, label: '😀😀😀' })),
      },
    }
    const result = importDocument(utf8(emit(document)), 'exercise')
    expect(result.ok && result.document).toEqual(document)
  })
  it('can read back the largest plan it writes', () => {
    const entry = { exercise: 'a'.repeat(64), duration: 3599, playerSwitch: false, pauseAfter: 3599 }
    const document: Plan = {
      kind: 'plan', id: 'b'.repeat(64), name: '😀'.repeat(80), language: 'de', description: '😀'.repeat(2000),
      entries: Array.from({ length: 100 }, () => entry),
    }
    const result = importDocument(utf8(emit(document)), 'plan')
    // The pause after the last entry is kept and warned about.
    expect(result.ok && result.warnings.map((w) => w.code)).toEqual(['plan.pause_after_last'])
    expect(result.ok && result.document).toEqual(document)
  })
})

describe('damaged files', () => {
  const root = process.env.TESTDATA ?? fileURLToPath(new URL('../testdata', import.meta.url))
  const folders: [string, DocumentKind][] = [
    ['exercises', 'exercise'], ['plans', 'plan'], ['bundles', 'bundle'], ['schedule', 'schedule'],
    ['history', 'history'],
  ]

  it('never throw, and whatever is accepted can be written and read again', () => {
    const sources = folders.flatMap(([folder, kind]) => readdirSync(join(root, 'valid', folder))
      .map((name) => [readFileSync(join(root, 'valid', folder, name)), kind] as const))
    expect(sources.length).toBeGreaterThan(0)
    const noise = [...utf8('{}[]",:\\' + 'u0001 9-.\n\tx'), 0, 0xff, 0xe2, 0x80]
    let seed = 4711
    const next = (bound: number) => (seed = (seed * 48271) % 2147483647) % bound

    for (let round = 0; round < 20_000; round++) {
      const [original, kind] = sources[next(sources.length)]
      const damaged = [...original]
      for (let change = next(4); change >= 0; change--) {
        const at = next(damaged.length)
        const action = next(3)
        if (action === 0) damaged[at] = noise[next(noise.length)]
        else if (action === 1) damaged.splice(at, 0, noise[next(noise.length)])
        else damaged.splice(at, 1)
      }
      const result = importDocument(new Uint8Array(damaged), kind)
      if (!result.ok) continue
      const again = importDocument(utf8(emit(result.document)), kind)
      expect(again.ok && again.document).toEqual(result.document)
    }
  }, 30_000)
})
