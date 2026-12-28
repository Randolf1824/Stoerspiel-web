// SPDX-License-Identifier: GPL-3.0-or-later
// Parser rules of SPEC 4.9.
import { describe, expect, it } from 'vitest'
import { parseJson } from '../src/core/json/parser'

const utf8 = (text: string) => new TextEncoder().encode(text)
/** Start of a JSON escape sequence. */
const U = '\\' + 'u'

function error(input: string | Uint8Array) {
  const result = parseJson(typeof input === 'string' ? utf8(input) : input)
  if (result.ok) throw new Error(`accepted: ${String(input)}`)
  return result.issue
}
const at = (input: string | Uint8Array) => {
  const issue = error(input)
  return [issue.code, issue.line, issue.column]
}
const nested = (levels: number, open: string, close: string, inner = '') =>
  open.repeat(levels) + inner + close.repeat(levels)

describe('parser', () => {
  it.each([
    '', ' ', '\n', '{}//x', '/*x*/{}', '[1,]', '{"a":1,}', "{'a':1}", "['a']", '{a:1}', '{', '}', '[', ']',
    '{"a"}', '{"a":}', '{"a" 1}', '[1 2]', '[,1]', '{,}', '{} {}', '{}x', '1 2', 'tru', 'True', 'nul', 'NaN',
    'Infinity', '-Infinity', '01', '-01', '+1', '-', '1.', '.5', '1e', '1e+', '0x1', '"', '"abc', '"a\\q"',
    '"a\\"', `"${U}12"`, `"${U}12g4"`, '"a\nb"', '"a\tb"', '"\x00"', '"\x1f"', '\x0c{}',
    '\xa0{}', '\u{2028}{}', '\u{feff}\u{feff}{}',
  ])('rejects %j as syntax error', (text) => {
    expect(error(text).code).toBe('json.syntax')
  })

  it('ignores exactly one byte order mark', () => {
    expect(parseJson(utf8('\u{feff}{}')).ok).toBe(true)
  })

  it('reports path, severity and position', () => {
    expect(error('{\n  "a": x\n}')).toMatchObject({ path: '', severity: 'error', line: 2, column: 8 })
  })

  it.each([
    [[0x22, 0x80, 0x22]], [[0x22, 0xc3, 0x22]], [[0x22, 0xc0, 0xaf, 0x22]], [[0x22, 0xed, 0xa0, 0x80, 0x22]],
    [[0x22, 0xf4, 0x90, 0x80, 0x80, 0x22]], [[0xff, 0xfe, 0x7b, 0, 0x7d, 0]], [[0x7b, 0x78, 0xff]],
    [[0x22, 0xe0, 0x80, 0xaf, 0x22]], [[0xf0, 0x80, 0x80, 0x80]], [[0xe2, 0x82]],
  ])('rejects invalid UTF-8 %j', (input) => {
    expect(error(new Uint8Array(input)).code).toBe('json.encoding')
  })

  it('points at the first invalid byte in code points', () => {
    const input = new Uint8Array([...utf8('\u{feff}{\n"ä😀'), 0xff])
    expect(at(input)).toEqual(['json.encoding', 2, 4])
  })

  it.each([
    ['D800'], ['DC00'], ['D800', 'x'], ['D800', '\\n'], ['D800', `${U}D800`], ['DE00', `${U}D83D`],
  ])('rejects unpaired surrogate %s %s', (hex, rest = '') => {
    expect(error(`"${U}${hex}${rest}"`).code).toBe('json.encoding')
    expect(error(`{"${U}${hex}${rest}": 1}`).code).toBe('json.encoding')
  })

  it('counts columns in code points', () => {
    expect(at('["😀", null]')).toEqual(['json.null_forbidden', 1, 7])
    expect(at('{\r\n\t"a": null}')).toEqual(['json.null_forbidden', 2, 7])
  })

  it('judges numbers', () => {
    for (const number of ['1.0', '-0.5', '1e2', '1E+2', '1e400', '99999999999999999999.5']) {
      expect(at(`[ ${number}]`)).toEqual(['json.not_integer', 1, 3])
    }
    for (const number of ['2147483648', '-2147483649', '-99999999999999999999999999', '1'.repeat(100_000)]) {
      expect(at(`[ ${number}]`)).toEqual(['json.int_out_of_range', 1, 3])
    }
    const result = parseJson(utf8('[2147483647, -2147483648, -0]'))
    const values = result.ok && result.root.type === 'array'
      ? result.root.items.map((item) => (item.type === 'int' ? item.value : null))
      : []
    expect(values).toEqual([2147483647, -2147483648, 0])
    expect(Object.is(values[2], 0)).toBe(true)
  })

  it('decodes escapes', () => {
    const result = parseJson(utf8(`"a\\n\\/${U}00e4${U}D83D${U}DE00"`))
    expect(result.ok && result.root.type === 'string' && result.root.value).toBe('a\n/ä😀')
  })

  it('rejects duplicate keys after resolving escapes', () => {
    expect(at('{"a": 1,\n "a": 2}')).toEqual(['security.duplicate_key', 2, 2])
    expect(error(`{"a": 1, "${U}0061": 2}`).code).toBe('security.duplicate_key')
    expect(error('{"__proto__": 1, "__proto__": 2}').code).toBe('security.duplicate_key')
    expect(parseJson(utf8('{"__proto__": 1, "constructor": 2, "toString": 3, "ä": 4, "a\u{308}": 5}')).ok).toBe(true)
  })

  it('limits the depth to ten', () => {
    expect(parseJson(utf8(nested(10, '[', ']'))).ok).toBe(true)
    expect(parseJson(utf8(nested(5, '{"a":[', ']}', '1'))).ok).toBe(true)
    expect(at(nested(11, '[', ']'))).toEqual(['security.depth_exceeded', 1, 11])
    expect(error(nested(11, '{"a":', '}', '1')).code).toBe('security.depth_exceeded')
    expect(error('['.repeat(100_000)).code).toBe('security.depth_exceeded')
  })

  it('reports only the first error', () => {
    expect(error('{"a": null, "a": 1.5}').code).toBe('json.null_forbidden')
    expect(error('{"a": 1, "a": null}').code).toBe('security.duplicate_key')
  })

  it('never throws for truncated or random input', () => {
    const document = utf8(`{"a": [1, -2, true, false, "x${U}00e4${U}D83D${U}DE00ö"], "b": {}}`)
    expect(parseJson(document).ok).toBe(true)
    for (let length = 0; length < document.length; length++) {
      expect(parseJson(document.subarray(0, length)).ok).toBe(false)
    }
    const alphabet = utf8(`{}[]",:${U}0123456789.eE+-truefalsn \n\t/ä\x00`)
    let seed = 42
    const next = (bound: number) => (seed = (seed * 48271) % 2147483647) % bound
    for (let round = 0; round < 20_000; round++) {
      parseJson(Uint8Array.from({ length: next(40) }, () => alphabet[next(alphabet.length)]))
    }
  })
})
