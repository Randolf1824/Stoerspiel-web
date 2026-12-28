// SPDX-License-Identifier: GPL-3.0-or-later
// The arithmetic of sorting by drag and drop (SPEC 6.4; EntryList.kt of the app).

const EDGE = 72
const SCROLL_STEP = 8

/** The place the row at `from` would take after being dragged by `distance`. */
export function dragTarget(heights: readonly number[], from: number, distance: number): number {
  let index = from
  let rest = distance
  // A neighbour is passed as soon as the dragged row covers more than half of it. Only in the direction of the drag:
  // what is left after passing a tall row must not take it back.
  if (distance > 0) {
    while (index + 1 < heights.length && rest > heights[index + 1]! / 2) rest -= heights[++index]!
  } else {
    while (index > 0 && -rest > heights[index - 1]! / 2) rest += heights[--index]!
  }
  return index
}

/** How far the row at `index` steps aside while `from` is held over `to`. */
export function dragShift(heights: readonly number[], from: number, to: number, index: number): number {
  const height = heights[from] ?? 0
  if (index > from && index <= to) return -height
  if (index >= to && index < from) return height
  return 0
}

/** Distance from the old place of the dragged row to the one it would take. */
export function dragGap(heights: readonly number[], from: number, to: number): number {
  const sum = (start: number, end: number) => heights.slice(start, end).reduce((all, h) => all + h, 0)
  return to >= from ? sum(from + 1, to + 1) : -sum(to, from)
}

export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const result = [...list]
  result.splice(to, 0, ...result.splice(from, 1))
  return result
}

interface Span { top: number; bottom: number }

/**
 * How far the page scrolls in this frame: only near an edge of `area`, only if the pointer has moved towards it since
 * the row was picked up at `grabbed`, and only until that end of the list is in view.
 */
export function scrollStep(area: Span, list: Span, pointer: number, grabbed: number): number {
  if (pointer < area.top + EDGE && pointer < grabbed && list.top < area.top) {
    return -Math.min(SCROLL_STEP, area.top - list.top)
  }
  if (pointer > area.bottom - EDGE && pointer > grabbed && list.bottom > area.bottom) {
    return Math.min(SCROLL_STEP, list.bottom - area.bottom)
  }
  return 0
}
