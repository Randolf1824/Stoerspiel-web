// SPDX-License-Identifier: GPL-3.0-or-later
// QR sharing and scanning (SPEC 6.6, 4.9): what is shown can be scanned and imported again.
import jsQR from 'jsqr'
import { afterEach, describe, expect, it } from 'vitest'
import { effectScope, nextTick, shallowRef } from 'vue'
import { fileMessage } from '../src/app/pages/share/issueText'
import { qrMatrix, QUIET, type QrMatrix } from '../src/app/pages/share/qrMatrix'
import { cameraFailure, initialScan, scan, type ScanState } from '../src/app/pages/share/scanState'
import { useCodes } from '../src/app/pages/share/useCodes'
import { emit } from '../src/core/json/emitter'
import type { Bundle, Exercise, ImportResult } from '../src/core/model'
import { importShared } from '../src/core/security/safeImporter'
import { encodeFrames } from '../src/core/share/qr'
import { setLocale } from '../src/i18n'

function read(source: object): Bundle | Exercise {
  const result = importShared(new TextEncoder().encode(JSON.stringify(source)))
  if (!result.ok || (result.document.kind !== 'bundle' && result.document.kind !== 'exercise')) {
    throw new Error(JSON.stringify(result.ok ? result.document.kind : result.issues.slice(0, 5)))
  }
  return result.document
}

const exercise = (id: string, description = 'x') => ({
  id, name: `Exercise ${id}`, category: 'technique', description, duration: '5m',
})
const single = read({ format: 1, kind: 'exercise', ...exercise('one') })

/** Text that compresses badly, so that several full codes are needed. */
function noise(length: number, seed: number): string {
  let state = seed
  let text = ''
  while (text.length < length) {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0
    text += String.fromCharCode(33 + (state >>> 16) % 57)
  }
  return text.replace(/[\\"]/g, 'a')
}

const bundle = read({
  format: 1,
  kind: 'bundle',
  plan: { id: 'big', name: 'Big', entries: Array.from({ length: 6 }, (_, i) => ({ exercise: `e${i}` })) },
  exercises: Array.from({ length: 6 }, (_, i) => exercise(`e${i}`, noise(600, i + 1))),
})

/** The picture as the page draws it: dark on light, with the quiet zone. */
function picture({ size, dark }: QrMatrix, scale: number) {
  const width = (size + 2 * QUIET) * scale
  const data = new Uint8ClampedArray(width * width * 4).fill(255)
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const col = Math.floor(x / scale) - QUIET
      const row = Math.floor(y / scale) - QUIET
      if (col >= 0 && row >= 0 && col < size && row < size && dark[row * size + col]) {
        data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3)
      }
    }
  }
  return { data, width }
}

function decode(frame: string): string {
  const { data, width } = picture(qrMatrix(frame), 3)
  return jsQR(data, width, width, { inversionAttempts: 'dontInvert' })?.data ?? ''
}

function scanAll(texts: string[]): { state: ScanState; result?: ImportResult } {
  let state = initialScan()
  let result: ImportResult | undefined
  for (const text of texts) {
    const step = scan(state, text)
    state = step.state
    result ??= step.result
  }
  return { state, result }
}

describe('generated codes', () => {
  it.each([['an exercise', single, 1], ['a bundle of several codes', bundle, 2]] as const)(
    'decode and import again: %s',
    (_, document, atLeast) => {
      const frames = encodeFrames(document, 'AB12')!
      expect(frames.length).toBeGreaterThanOrEqual(atLeast)
      const decoded = frames.map(decode)
      expect(decoded).toEqual(frames)
      const { state, result } = scanAll(decoded.reverse())
      expect(state.done).toBe(true)
      expect(result?.ok && emit(result.document as Bundle, 'compact')).toBe(emit(document, 'compact'))
    },
    20_000,
  )
})

describe('scanning', () => {
  const frames = encodeFrames(bundle, 'AB12')!
  const other = encodeFrames(bundle, 'CD34')!

  it('tells foreign and broken codes apart', () => {
    expect(scanAll(['https://example.org']).state.notice).toBe('notACode')
    expect(scanAll(['TT1/3/2/AB12/XYZ']).state.notice).toBe('broken')
  })

  it('counts a part once and ignores other sets until restarted', () => {
    const { state } = scanAll([frames[1]!, frames[1]!, other[0]!])
    expect([...state.collector.parts.keys()]).toEqual([2])
    expect(state.collector.total).toBe(frames.length)
    expect(state.notice).toBe('otherSet')
    expect(scan(initialScan(), other[0]!).state.collector.set).toBe('CD34')
  })

  it('a new part clears the notice, and nothing happens after the last one', () => {
    expect(scanAll(['hello', frames[0]!]).state.notice).toBeNull()
    const { state } = scanAll(frames)
    expect(scan(state, 'hello')).toEqual({ state })
  })

  it('maps camera errors', () => {
    expect(cameraFailure('NotAllowedError')).toBe('denied')
    expect(cameraFailure('SecurityError')).toBe('denied')
    expect(cameraFailure('NotFoundError')).toBe('none')
    expect(cameraFailure('NotReadableError')).toBe('none')
  })
})

describe('codes of the share page', () => {
  it('keep their set while the content is the same', async () => {
    let next = 0
    const source = shallowRef<Exercise | Bundle | null>(single)
    const scope = effectScope()
    const codes = scope.run(() => useCodes(() => source.value, () => (next += 0.1)))!
    const first = codes.value
    expect(first).toHaveLength(1)
    source.value = { ...(single as Exercise) }
    await nextTick()
    expect(codes.value).toBe(first)
    source.value = { ...(single as Exercise), name: 'Changed' }
    await nextTick()
    expect(codes.value).not.toBe(first)
    source.value = null
    await nextTick()
    expect(codes.value).toBeNull()
    scope.stop()
  })
})

describe('messages of a refused import', () => {
  afterEach(() => setLocale('system'))

  const codes = ['json.syntax', 'security.too_large', 'schema.wrong_kind', 'schema.wrong_type', 'share.corrupt',
    'file.unreadable', 'string.blank', 'plan.pause_after_last', 'ref.unresolved', 'array.empty']

  it.each(['en', 'de'] as const)('has a text for every code (%s)', (language) => {
    setLocale(language)
    for (const code of codes) {
      const text = fileMessage({ code, path: '', severity: 'error', args: { limit: '65536', id: 'a' } })
      expect(text, code).not.toMatch(/^(file|error|word)_|%/)
    }
  })

  it('fills the arguments', () => {
    setLocale('en')
    const args = { limit: '65536', expected: 'bundle', found: 'history' }
    expect(fileMessage({ code: 'security.too_large', path: '', severity: 'error', args })).toContain('64')
    expect(fileMessage({ code: 'schema.wrong_kind', path: '', severity: 'error', args })).toContain('training log')
  })
})
