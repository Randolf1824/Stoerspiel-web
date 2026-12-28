// SPDX-License-Identifier: GPL-3.0-or-later
// At most one training, also with several tabs (SPEC 11.3).

/** Resolves a function that gives the lock back, or null if another tab holds it. */
export type AcquireLock = () => Promise<(() => void) | null>

export const webLock: AcquireLock = () => {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  // Plain HTTP has no locks; then only this tab is watched over.
  if (!locks) return Promise.resolve(() => undefined)
  return new Promise((resolve) => {
    void locks.request('stoerspiel-training', { ifAvailable: true }, (lock) => {
      if (!lock) {
        resolve(null)
        return undefined
      }
      return new Promise<void>((release) => resolve(release))
    })
  })
}
