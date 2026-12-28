// SPDX-License-Identifier: GPL-3.0-or-later
// The deterministic writer of SPEC 4.1.
import type { Document } from '../model'
import { toTree, type Tree } from './tree'

export type JsonStyle = 'file' | 'compact'

/**
 * The document must satisfy the rules of SPEC 4, as models built by the validator do. Ordering and omission are
 * applied here, but values are not validated.
 *
 * Throws if a string holds a control character other than newline and tab, or an unpaired surrogate: SPEC 4.1 has
 * no way to write them.
 */
export function emit(doc: Document, style: JsonStyle = 'file'): string {
  const out = write(toTree(doc), style, 0)
  return style === 'file' ? `${out}\n` : out
}

/** Arrays of scalars stay on one line, everything else gets one line per element. */
function write(value: Tree, style: JsonStyle, indent: number): string {
  if (typeof value === 'string') return quote(value)
  if (typeof value !== 'object') return String(value)
  const file = style === 'file'
  if (Array.isArray(value)) {
    const items = value.map((item) => write(item, style, indent + 1))
    const multiline = file && value.some((item) => typeof item === 'object' && !Array.isArray(item))
    return block('[', ']', items, multiline, file ? ', ' : ',', indent)
  }
  const members = Object.entries(value).map(
    ([key, item]) => `${quote(key)}${file ? ': ' : ':'}${write(item, style, indent + 1)}`)
  return block('{', '}', members, file && members.length > 0, ',', indent)
}

function block(open: string, close: string, parts: string[], multiline: boolean, separator: string, indent: number) {
  if (!multiline) return open + parts.join(separator) + close
  const inner = `\n${'  '.repeat(indent + 1)}`
  return `${open}${inner}${parts.join(`,${inner}`)}\n${'  '.repeat(indent)}${close}`
}

function quote(text: string): string {
  let out = '"'
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0
    if (char === '"') out += '\\"'
    else if (char === '\\') out += '\\\\'
    else if (char === '\n') out += '\\n'
    else if (char === '\t') out += '\\t'
    else if (code < 0x20 || (code >= 0xd800 && code <= 0xdfff)) {
      throw new RangeError(`cannot write U+${code.toString(16).toUpperCase().padStart(4, '0')}`)
    } else out += char
  }
  return `${out}"`
}
