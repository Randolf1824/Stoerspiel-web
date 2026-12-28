// SPDX-License-Identifier: GPL-3.0-or-later
// Keeps the screen on while something is in view (SPEC 11.3). The browser drops the lock whenever the page is
// hidden, so it is asked for again when the page is back.
import { onScopeDispose, watch } from 'vue'

export class ScreenWakeLock {
  private wanted = false
  private sentinel: WakeLockSentinel | null = null
  private asking = false

  constructor() {
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.visible)
  }

  set(wanted: boolean): void {
    this.wanted = wanted
    void this.apply()
  }

  dispose(): void {
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.visible)
    this.set(false)
  }

  private readonly visible = () => void this.apply()

  private async apply(): Promise<void> {
    if (this.asking || typeof navigator === 'undefined' || !navigator.wakeLock) return
    this.asking = true
    try {
      if (this.wanted && (!this.sentinel || this.sentinel.released) && document.visibilityState === 'visible') {
        this.sentinel = await navigator.wakeLock.request('screen')
      }
      if (!this.wanted && this.sentinel) {
        await this.sentinel.release()
        this.sentinel = null
      }
    } catch {
      // Refused, for example with a low battery; the screen then goes off as usual.
    }
    this.asking = false
  }
}

/** For pages: the screen stays on while `active` is true and the page exists. */
export function useWakeLock(active: () => boolean): void {
  const lock = new ScreenWakeLock()
  watch(active, (value) => lock.set(value), { immediate: true })
  onScopeDispose(() => lock.dispose())
}
