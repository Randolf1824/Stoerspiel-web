// SPDX-License-Identifier: GPL-3.0-or-later
// The checks for free text of SPEC 4.9, shared by the reading of files and the editors.

export interface TextProblem { code: string; args: Record<string, string> }

export interface TextLength { min: number; max: number }

export const NAME_LENGTH: TextLength = { min: 1, max: 80 }
export const DESCRIPTION_LENGTH: TextLength = { min: 0, max: 2000 }
export const LABEL_LENGTH: TextLength = { min: 1, max: 3 }
export const PARTNER_LENGTH: TextLength = { min: 0, max: 80 }
export const NOTE_LENGTH: TextLength = { min: 0, max: 2000 }

const BLANK = /^\p{White_Space}+$/u
const CONTROL = /[\x00-\x1f\x7f-\x9f]/
const CONTROL_MULTILINE = /[\x00-\x08\x0b-\x1f\x7f-\x9f]/
/** Characters that change the direction of text and could disguise it. */
const BIDI = /[\u{202a}-\u{202e}\u{2066}-\u{2069}]/u
const UNSAFE = /[\x00-\x1f\x7f-\x9f\u{202a}-\u{202e}\u{2066}-\u{2069}]/gu

export function codePointLength(text: string): number {
  let length = 0
  for (let i = 0; i < text.length; i += (text.codePointAt(i) ?? 0) > 0xffff ? 2 : 1) length++
  return length
}

/** The checks are independent. `multiline` additionally allows newline and tab. */
export function textProblems(text: string, length: TextLength, multiline = false): TextProblem[] {
  const problems: TextProblem[] = []
  const codePoints = codePointLength(text)
  if (codePoints < length.min || codePoints > length.max) {
    problems.push({ code: 'string.length', args: { min: String(length.min), max: String(length.max) } })
  }
  // A field without minimum length may be empty, then it may also be blank.
  if (length.min > 0 && BLANK.test(text)) problems.push({ code: 'string.blank', args: {} })
  if ((multiline ? CONTROL_MULTILINE : CONTROL).test(text)) {
    problems.push({ code: 'security.control_char', args: {} })
  }
  if (BIDI.test(text)) problems.push({ code: 'security.bidi_char', args: {} })
  return problems
}

/**
 * Makes input text safe to show: control and direction characters are written as escapes (SPEC 4.8). Also needed
 * for names of files that were not accepted.
 */
export function masked(text: string): string {
  return text.replace(UNSAFE, (char) => `\\u${char.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`)
}
