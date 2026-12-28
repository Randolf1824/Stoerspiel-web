// SPDX-License-Identifier: GPL-3.0-or-later
// Strict RFC 8259 parser with the additional rules of SPEC 4.9. Any value may be the root; whether it has to be
// an object is checked by the validator, size limits are the job of the importer.
import type { Issue } from '../model'
import type { JsonArray, JsonInt, JsonMember, JsonNode, JsonObject } from './node'

export const MAX_DEPTH = 10

/** Parsing stops at the first error, so a failure has exactly one issue. */
export type JsonResult = { ok: true; root: JsonNode } | { ok: false; issue: Issue }

export function parseJson(bytes: Uint8Array): JsonResult {
  // The whole input is checked before parsing. The decoder drops exactly one byte order mark.
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let text: string
  try {
    text = decoder.decode(bytes)
  } catch {
    return { ok: false, issue: encodingIssue(decoder.decode(bytes.subarray(0, validLength(bytes)))) }
  }
  try {
    return { ok: true, root: new Reader(text).document() }
  } catch (failure) {
    if (failure instanceof ParseFailure) return { ok: false, issue: failure.issue }
    throw failure
  }
}

/** Length of the valid UTF-8 at the start (RFC 3629). */
function validLength(bytes: Uint8Array): number {
  let i = 0
  while (i < bytes.length) {
    const lead = bytes[i]
    if (lead < 0x80) {
      i++
      continue
    }
    const length = lead >= 0xc2 && lead <= 0xdf ? 2 : lead >= 0xe0 && lead <= 0xef ? 3
      : lead >= 0xf0 && lead <= 0xf4 ? 4 : 0
    if (length === 0 || i + length > bytes.length) return i
    // The second byte is restricted to exclude overlong forms, surrogates and values above U+10FFFF.
    const low = lead === 0xe0 ? 0xa0 : lead === 0xf0 ? 0x90 : 0x80
    const high = lead === 0xed ? 0x9f : lead === 0xf4 ? 0x8f : 0xbf
    if (bytes[i + 1] < low || bytes[i + 1] > high) return i
    for (let k = 2; k < length; k++) if ((bytes[i + k] & 0xc0) !== 0x80) return i
    i += length
  }
  return i
}

function encodingIssue(validPrefix: string): Issue {
  let line = 1
  let column = 1
  for (const char of validPrefix) {
    if (char === '\n') {
      line++
      column = 1
    } else {
      column++
    }
  }
  return { code: 'json.encoding', path: '', line, column, severity: 'error', args: {} }
}

/** Only used to leave the recursive descent; never escapes parseJson. */
class ParseFailure {
  readonly issue: Issue

  constructor(issue: Issue) {
    this.issue = issue
  }
}

interface Mark { line: number; column: number }

const ESCAPES = new Map([
  ['"', '"'], ['\\', '\\'], ['/', '/'], ['b', '\b'], ['f', '\f'], ['n', '\n'], ['r', '\r'], ['t', '\t'],
])

class Reader {
  private readonly text: string
  private index = 0
  private line = 1
  private column = 1
  private depth = 0

  constructor(text: string) {
    this.text = text
  }

  document(): JsonNode {
    this.skipWhitespace()
    const root = this.value()
    this.skipWhitespace()
    if (this.peek() !== '') this.fail('json.syntax')
    return root
  }

  /** The current UTF-16 unit, '' at the end. */
  private peek(): string {
    return this.text.charAt(this.index)
  }

  private mark(): Mark {
    return { line: this.line, column: this.column }
  }

  private fail(code: string, at: Mark = this.mark()): never {
    throw new ParseFailure({ code, path: '', line: at.line, column: at.column, severity: 'error', args: {} })
  }

  private advance(): void {
    const unit = this.text.charCodeAt(this.index++)
    if (unit === 0x0a) {
      this.line++
      this.column = 1
    } else if (unit < 0xdc00 || unit > 0xdfff) {
      // A surrogate pair is one code point and counts as one column.
      this.column++
    }
  }

  private consume(expected: string): boolean {
    if (this.peek() !== expected) return false
    this.advance()
    return true
  }

  private expect(expected: string): void {
    if (!this.consume(expected)) this.fail('json.syntax')
  }

  private skipWhitespace(): void {
    for (;;) {
      const char = this.peek()
      if (char !== ' ' && char !== '\t' && char !== '\n' && char !== '\r') return
      this.advance()
    }
  }

  private value(): JsonNode {
    const start = this.mark()
    const char = this.peek()
    switch (char) {
      case '{':
        return this.nested(start, () => this.object(start))
      case '[':
        return this.nested(start, () => this.array(start))
      case '"':
        return { type: 'string', value: this.string(), line: start.line, column: start.column }
      case 't':
        this.literal('true')
        return { type: 'bool', value: true, line: start.line, column: start.column }
      case 'f':
        this.literal('false')
        return { type: 'bool', value: false, line: start.line, column: start.column }
      case 'n':
        this.literal('null')
        return this.fail('json.null_forbidden', start)
      default:
        if (char === '-' || this.isDigit()) return this.number(start)
        return this.fail('json.syntax')
    }
  }

  /** Checks the limit before descending, so the recursion never gets deeper than MAX_DEPTH. */
  private nested<T>(start: Mark, body: () => T): T {
    if (this.depth === MAX_DEPTH) this.fail('security.depth_exceeded', start)
    this.depth++
    const node = body()
    this.depth--
    return node
  }

  private object(start: Mark): JsonObject {
    this.advance()
    const members: JsonMember[] = []
    const names = new Set<string>()
    this.skipWhitespace()
    if (!this.consume('}')) {
      do {
        this.skipWhitespace()
        const key = this.mark()
        if (this.peek() !== '"') this.fail('json.syntax')
        const name = this.string()
        if (names.has(name)) this.fail('security.duplicate_key', key)
        names.add(name)
        this.skipWhitespace()
        this.expect(':')
        this.skipWhitespace()
        members.push({ name, line: key.line, column: key.column, value: this.value() })
        this.skipWhitespace()
      } while (this.consume(','))
      this.expect('}')
    }
    return { type: 'object', members, line: start.line, column: start.column }
  }

  private array(start: Mark): JsonArray {
    this.advance()
    const items: JsonNode[] = []
    this.skipWhitespace()
    if (!this.consume(']')) {
      do {
        this.skipWhitespace()
        items.push(this.value())
        this.skipWhitespace()
      } while (this.consume(','))
      this.expect(']')
    }
    return { type: 'array', items, line: start.line, column: start.column }
  }

  private literal(word: string): void {
    for (const char of word) this.expect(char)
  }

  private isDigit(): boolean {
    const unit = this.text.charCodeAt(this.index)
    return unit >= 0x30 && unit <= 0x39
  }

  private digits(): void {
    if (!this.isDigit()) this.fail('json.syntax')
    while (this.isDigit()) this.advance()
  }

  /** Reads a complete RFC 8259 number before judging it, so malformed numbers stay syntax errors. */
  private number(start: Mark): JsonInt {
    const first = this.index
    this.consume('-')
    // No leading zeros: after a single 0 the integer part is over.
    if (!this.consume('0')) this.digits()
    let integral = true
    if (this.consume('.')) {
      integral = false
      this.digits()
    }
    if (this.consume('e') || this.consume('E')) {
      integral = false
      if (!this.consume('+')) this.consume('-')
      this.digits()
    }
    if (this.isDigit()) this.fail('json.syntax')
    if (!integral) this.fail('json.not_integer', start)
    const value = Number(this.text.slice(first, this.index))
    if (value < -2147483648 || value > 2147483647) this.fail('json.int_out_of_range', start)
    // `+ 0` turns -0 into 0.
    return { type: 'int', value: value + 0, line: start.line, column: start.column }
  }

  private string(): string {
    this.advance()
    let result = ''
    let from = this.index
    for (;;) {
      const unit = this.text.charCodeAt(this.index)
      if (Number.isNaN(unit) || unit < 0x20) this.fail('json.syntax')
      if (unit === 0x22) break
      if (unit === 0x5c) {
        result += this.text.slice(from, this.index) + this.escape()
        from = this.index
      } else {
        this.advance()
      }
    }
    result += this.text.slice(from, this.index)
    this.advance()
    return result
  }

  private escape(): string {
    const start = this.mark()
    this.advance()
    const kind = this.peek()
    if (kind === 'u') return this.unicodeEscape(start)
    const char = ESCAPES.get(kind) ?? this.fail('json.syntax')
    this.advance()
    return char
  }

  /** Reads `uXXXX`, and for a high surrogate also the following escape. */
  private unicodeEscape(start: Mark): string {
    const first = this.hexUnit()
    if (first >= 0xdc00 && first <= 0xdfff) this.fail('json.encoding', start)
    if (first < 0xd800 || first > 0xdbff) return String.fromCharCode(first)
    if (!this.consume('\\') || this.peek() !== 'u') this.fail('json.encoding', start)
    const second = this.hexUnit()
    if (second < 0xdc00 || second > 0xdfff) this.fail('json.encoding', start)
    return String.fromCharCode(first, second)
  }

  private hexUnit(): number {
    this.advance() // the 'u'
    let unit = 0
    for (let i = 0; i < 4; i++) {
      const digit = '0123456789abcdef'.indexOf(this.peek().toLowerCase() || ' ')
      if (digit < 0) this.fail('json.syntax')
      unit = unit * 16 + digit
      this.advance()
    }
    return unit
  }
}
