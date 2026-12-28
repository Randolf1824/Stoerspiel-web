// SPDX-License-Identifier: GPL-3.0-or-later
// Open sheets and dialogs, so that "Back" closes the topmost one first (SPEC 11.4, design system 0008).

const stack: { close: () => void }[] = []

/** @returns removes the overlay again */
export function registerOverlay(close: () => void): () => void {
  const entry = { close }
  stack.push(entry)
  return () => {
    const index = stack.indexOf(entry)
    if (index >= 0) stack.splice(index, 1)
  }
}

/** Asks the topmost overlay to close; false if none is open. */
export function closeTopOverlay(): boolean {
  const top = stack[stack.length - 1]
  top?.close()
  return top !== undefined
}
