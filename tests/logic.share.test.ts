// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 6.6, 4.9 and 4.12: QR codes. testdata/qr was written by an independent implementation.
import { readdirSync, readFileSync } from 'node:fs'
import { constants, deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import type { Bundle, Exercise, Plan } from '@/core/model'
import { importShared } from '@/core/security/safeImporter'
import { decodeBase45, encodeBase45 } from '@/core/share/base45'
import { inflateRaw } from '@/core/share/inflate'
import { addPart, bundleOf, emptyCollector, encodeFrames, isComplete, randomSet, readFrame, readTransfer }
  from '@/core/share/qr'
import type { QrCollector } from '@/core/share/qr'

const folder = new URL('../testdata/qr/', import.meta.url)
const read = (name: string) => readFileSync(new URL(name, folder))
const lines = (name: string) => read(name).toString('utf8').split('\n').filter((l) => l !== '')
const cases = (sub: string) => readdirSync(new URL(sub, folder)).filter((n) => n.endsWith('.qr'))

function documentOf(name: string) {
  const result = importShared(new Uint8Array(read(name)))
  if (!result.ok) throw new Error(name)
  return result.document
}

function collect(frames: readonly string[]): QrCollector {
  return frames.reduce((collector, text) => {
    const frame = readFrame(text)
    if (frame.type !== 'part') throw new Error(text)
    return addPart(collector, frame.part).collector
  }, emptyCollector())
}

function outcome(frames: readonly string[]): unknown {
  let collector = emptyCollector()
  for (const text of frames) {
    const frame = readFrame(text)
    if (frame.type === 'notATrainingCode') return { result: 'not_a_training_code' }
    if (frame.type === 'invalid') return { result: 'invalid_frame' }
    collector = addPart(collector, frame.part).collector
  }
  const result = readTransfer(collector)
  if (result.ok) return { result: 'accepted' }
  return { result: 'rejected', codes: result.issues.map((i) => i.code) }
}

describe('Base45', () => {
  it('matches the examples of RFC 9285', () => {
    for (const [plain, coded] of [['AB', 'BB8'], ['Hello!!', '%69 VD92EX0'], ['base-45', 'UJCLQE7W581'], ['', '']]) {
      const bytes = new TextEncoder().encode(plain)
      expect(encodeBase45(bytes)).toBe(coded)
      expect(decodeBase45(coded!)).toEqual(bytes)
    }
  })

  it('refuses what is no Base45', () => {
    for (const text of ['A', 'AAAA', 'bb8', 'BB8_', ':::', '::']) expect(decodeBase45(text), text).toBeNull()
  })
})

describe('inflate', () => {
  const sample = new TextEncoder().encode(
    Array.from({ length: 3000 }, (_, i) => `line ${(i * 7919) % 1009} of text; `).join(''),
  )
  const variants = {
    stored: deflateRawSync(sample, { level: 0 }),
    fixed: deflateRawSync(sample, { strategy: constants.Z_FIXED }),
    dynamic: deflateRawSync(sample, { level: 9 }),
  }

  it.each(Object.entries(variants))('reads %s blocks', (_, data) => {
    expect(inflateRaw(new Uint8Array(data), sample.length)).toEqual({ type: 'data', bytes: sample })
  })

  it.each(Object.entries(variants))('stops %s blocks over the limit and refuses damaged ones', (_, data) => {
    const bytes = new Uint8Array(data)
    expect(inflateRaw(bytes, sample.length - 1)).toEqual({ type: 'tooLarge' })
    expect(inflateRaw(bytes.slice(0, -1), sample.length).type).toBe('corrupt')
    expect(inflateRaw(new Uint8Array([...bytes, 0]), sample.length).type).toBe('corrupt')
  })
})

describe('frames', () => {
  it('tells foreign from broken codes', () => {
    for (const text of ['', 'TT2/1/1/AAAA/BB8', 'tt1/1/1/AAAA/BB8']) {
      expect(readFrame(text).type, text).toBe('notATrainingCode')
    }
    for (const text of ['TT1/', 'TT1/0/1/AAAA/BB8', 'TT1/1/0/AAAA/BB8', 'TT1/1/1/AAAA', 'TT1/1/1/AAAA/',
      'TT1/x/1/AAAA/BB8', 'TT1/01/1/AAAA/BB8', 'TT1/1/1/AAA/BB8', `TT1/1/1/AAAA/${'A'.repeat(5000)}`]) {
      expect(readFrame(text).type, text).toBe('invalid')
    }
    expect(readFrame('TT1/1/1/AAAA/A/B')).toMatchObject({ part: { data: 'A/B' } })
  })

  it('collects parts in any order and ignores duplicates and other sets', () => {
    const part = (text: string) => (readFrame(text) as { part: Parameters<typeof addPart>[1] }).part
    const first = addPart(emptyCollector(), part('TT1/1/2/AAAA/BB8'))
    expect(first.result).toBe('added')
    expect(addPart(first.collector, part('TT1/1/2/AAAA/BB8')).result).toBe('duplicate')
    expect(addPart(first.collector, part('TT1/2/2/BBBB/BB8')).result).toBe('otherSet')
    expect(addPart(first.collector, part('TT1/2/3/AAAA/BB8')).result).toBe('otherSet')
    expect(isComplete(addPart(first.collector, part('TT1/2/2/AAAA/BB8')).collector)).toBe(true)
  })
})

describe('testdata', () => {
  it.each(cases('.'))('reads %s of another implementation', (name) => {
    const result = readTransfer(collect(lines(name).reverse()))
    expect(result.ok && result.document).toEqual(documentOf(name.replace(/qr$/, 'json')))
  })

  it.each(cases('malicious/'))('refuses %s', (name) => {
    const expected = JSON.parse(read(`malicious/${name.replace(/qr$/, 'expected.json')}`).toString('utf8')) as unknown
    expect(outcome(lines(`malicious/${name}`))).toEqual(expected)
  })
})

describe('codec', () => {
  const sample = () => documentOf('several-parts.json') as Bundle

  it('writes what can be read again', () => {
    const frames = encodeFrames(sample(), '0A9F', 100)!
    expect(frames.length).toBeGreaterThan(1)
    frames.forEach((frame, i) => {
      expect(frame.startsWith(`TT1/${i + 1}/${frames.length}/0A9F/`)).toBe(true)
      expect(frame).toMatch(/^[0-9A-Z $%*+\-./:]+$/)
    })
    const result = readTransfer(collect(frames))
    expect(result.ok && result.document).toEqual(sample())
  })

  it('writes a single exercise', () => {
    const exercise = documentOf('exercise.json') as Exercise
    const result = readTransfer(collect(encodeFrames(exercise, '0A9F')!))
    expect(result.ok && result.document).toEqual(exercise)
  })

  it('refuses more than 16 parts and makes sets of four hex digits', () => {
    expect(encodeFrames(sample(), '1A2F', 10)).toBeNull()
    expect(randomSet(() => 0)).toBe('0000')
    expect(randomSet(() => 0.99999999)).toBe('FFFF')
  })

  it('bundles every exercise once, in the order of the plan', () => {
    const plan: Plan = { kind: 'plan', id: 'p', name: 'P', entries: ['b', 'a', 'b'].map((e) => ({ exercise: e })) }
    const exercise = (id: string) => ({ ...(documentOf('exercise.json') as Exercise), id })
    const library = new Map(['a', 'b', 'c'].map((id) => [id, exercise(id)]))
    expect(bundleOf(plan, library)!.exercises.map((e) => e.id)).toEqual(['b', 'a'])
    library.delete('b')
    expect(bundleOf(plan, library)).toBeNull()
  })
})
