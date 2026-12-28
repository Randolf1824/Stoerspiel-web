// SPDX-License-Identifier: GPL-3.0-or-later
// Ball numbers of an arrow (SPEC 4.5).
import type { Arrow } from './model'

/** The last ball number a file may hold. */
export const LAST_BALL = 99

const distinctSorted = (numbers: number[]) => [...new Set(numbers)].sort((a, b) => a - b)

/** The numbers of the balls that fly along this arrow, in order; empty without numbers. */
export function balls(arrow: Arrow): number[] {
  const first = arrow.n
  if (first === undefined) return []
  const last = Math.min(first + arrow.times - 1, LAST_BALL)
  const row = Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i)
  return distinctSorted([...row, ...arrow.also])
}

/** The arrow as the ball with these numbers: numbers in a row are kept as `times`. */
export function withBalls(arrow: Arrow, numbers: number[]): Arrow {
  const sorted = distinctSorted(numbers)
  if (sorted.length === 0) {
    const result: Arrow = { ...arrow, also: [] }
    delete result.n
    return result
  }
  const first = sorted[0]
  const inARow = sorted[sorted.length - 1] - first === sorted.length - 1
  return { ...arrow, n: first, times: inARow ? sorted.length : 1, also: inARow ? [] : sorted.slice(1) }
}
