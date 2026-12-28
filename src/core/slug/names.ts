// SPDX-License-Identifier: GPL-3.0-or-later
// Names that may be used only once among the exercises, and once among the plans (SPEC 6.2).
const MAX_LENGTH = 80

/** What is compared: without outer space and without case. */
export const nameKey = (name: string): string => name.trim().toLowerCase()

/** `name` followed by `tail`; a name that would become too long (code points) is shortened, never the tail. */
export function withTail(name: string, tail: string): string {
  const room = Math.max(MAX_LENGTH - [...tail].length, 0)
  const trimmed = name.trim()
  const points = [...trimmed]
  return (points.length > room ? points.slice(0, room).join('').trimEnd() : trimmed) + tail
}

/** `name` if its key is not in `taken`, else with " (2)", " (3)" … (SPEC 6.6). */
export function numberedName(name: string, taken: ReadonlySet<string>): string {
  if (!taken.has(nameKey(name))) return name
  for (let number = 2; ; number++) {
    const candidate = withTail(name, ` (${number})`)
    if (!taken.has(nameKey(candidate))) return candidate
  }
}
