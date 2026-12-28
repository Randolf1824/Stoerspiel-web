// SPDX-License-Identifier: GPL-3.0-or-later
// Whether an editor holds anything that is not saved: equality by value, whatever the order of the keys.
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (a instanceof Map || b instanceof Map) {
    if (!(a instanceof Map) || !(b instanceof Map) || a.size !== b.size) return false
    return [...a].every(([key, value]) => b.has(key) && sameValue(value, b.get(key)))
  }
  if (Array.isArray(a) && (!Array.isArray(b) || a.length !== b.length)) return false
  const x = a as Record<string, unknown>
  const y = b as Record<string, unknown>
  // A missing key and undefined are the same.
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((key) => sameValue(x[key], y[key]))
}
