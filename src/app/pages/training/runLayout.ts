// SPDX-License-Identifier: GPL-3.0-or-later
// The size of the remaining time, fitted to the window (RunScreen.kt). All sizes in px.

/** Five digits take about this many times the size of the font. */
const DIGITS = 2.8
const LARGE_TYPE = 1.3

/** From here on a wide window is a desktop or a tablet, not a turned phone. */
export const ROOMY_HEIGHT = 600

export interface TimerRoom {
  /** width of the column the time stands in */
  column: number
  /** height of the screen */
  height: number
  pause: boolean
  /** font size of the browser against its default */
  scale: number
}

/** Turned sideways or on a desktop. A tall window reads from farther away and gets larger numbers. */
export function timerSize({ column, height, pause, scale }: TimerRoom): number {
  const roomy = height >= ROOMY_HEIGHT
  const largest = pause ? (roomy ? 144 : 72) : roomy ? 240 : 150
  // What stands around the time keeps its room, so that nothing is half hidden.
  const room = pause || scale > LARGE_TYPE ? largest : height - 135 - 56 * scale
  return Math.max(40, Math.floor(Math.min(largest, room, height * 0.42, column / DIGITS)))
}

/** Upright: it follows the font size a little. */
export const tallTimerSize = (column: number, scale: number): number =>
  Math.floor(Math.min(104 * scale, 120, column / DIGITS))

export const farTimeSize = (width: number, height: number): number =>
  Math.max(40, Math.floor(Math.min(width / DIGITS, height * 0.45)))

export const isLargeType = (scale: number): boolean => scale > LARGE_TYPE
