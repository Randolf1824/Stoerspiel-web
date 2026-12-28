// SPDX-License-Identifier: GPL-3.0-or-later
/** False if a text of `value` holds half a surrogate pair, which would silently become U+FFFD when encoded. */
export function isWritable(value: unknown): boolean {
  if (typeof value === 'string') return !/\p{Surrogate}/u.test(value)
  if (typeof value !== 'object' || value === null) return true
  return Object.values(value).every(isWritable)
}
