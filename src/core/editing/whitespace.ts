// SPDX-License-Identifier: GPL-3.0-or-later
// Whitespace as the Unicode property White_Space; the definition of JavaScript differs from it.
const WHITE = /^\p{White_Space}$/u

export const isWhiteSpace = (char: string): boolean => WHITE.test(char)

export function trimWhiteSpace(text: string): string {
  let start = 0
  let end = text.length
  while (start < end && isWhiteSpace(text[start]!)) start++
  while (end > start && isWhiteSpace(text[end - 1]!)) end--
  return text.slice(start, end)
}
