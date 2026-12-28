// SPDX-License-Identifier: GPL-3.0-or-later
// Ids suggested from names (SPEC 6.2).
const MAX_LENGTH = 64
const FALLBACK = 'untitled'

// Letters that have no decomposition into a base letter and a mark.
const FOLDED = new Map([
  ['ä', 'ae'], ['ö', 'oe'], ['ü', 'ue'], ['ß', 'ss'], ['æ', 'ae'], ['œ', 'oe'], ['ø', 'o'], ['ł', 'l'], ['đ', 'd'],
])

// A cut must not leave a hyphen at the end.
const cut = (text: string, length: number) => text.slice(0, length).replace(/-+$/, '')

/** The result is always a valid id. */
export function slugOf(name: string): string {
  const spelled = Array.from(name.toLowerCase(), (char) => FOLDED.get(char) ?? char).join('')
  const slug = spelled
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .split(/[^a-z0-9]+/)
    .filter((part) => part !== '')
    .join('-')
  return cut(slug, MAX_LENGTH) || FALLBACK
}

/** The id for `name` that is not in `taken`: the plain one, else with `-2`, `-3` … */
export function uniqueSlug(name: string, taken: ReadonlySet<string>): string {
  const base = slugOf(name)
  if (!taken.has(base)) return base
  for (let number = 2; ; number++) {
    const suffix = `-${number}`
    const candidate = cut(base, MAX_LENGTH - suffix.length) + suffix
    if (!taken.has(candidate)) return candidate
  }
}
