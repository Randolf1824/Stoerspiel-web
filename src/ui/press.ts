// SPDX-License-Identifier: GPL-3.0-or-later
// Press layer (design-projekt.md): a short tap shows the full layer first and fades only then.
import type { Directive } from 'vue'

export interface PressOptions {
  /** 'row': the layer reaches 12 px beyond the sides; 'inset': it keeps a margin inside a navigation cell. */
  kind?: 'row' | 'inset'
  /** shrink to 97 %: only main button, icon buttons and stepper buttons */
  scale?: boolean
}

const PRESS_IN_MS = 120
const cleanups = new WeakMap<HTMLElement, () => void>()

function mark(el: HTMLElement, options: PressOptions | undefined): void {
  // Only controls respond; a row that merely shows something has no layer.
  if (!el.matches('button, a, label, [role]')) return
  el.setAttribute('data-press', [options?.kind, options?.scale ? 'scale' : ''].filter(Boolean).join(' '))
}

export const vPress: Directive<HTMLElement, PressOptions | undefined> = {
  mounted(el, binding) {
    mark(el, binding.value)
    let since = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const press = () => {
      clearTimeout(timer)
      since = Date.now()
      el.setAttribute('data-pressed', '')
    }
    const release = () => {
      clearTimeout(timer)
      timer = setTimeout(() => el.removeAttribute('data-pressed'), Math.max(0, PRESS_IN_MS - (Date.now() - since)))
    }
    const down = (event: PointerEvent) => {
      if (event.button === 0) press()
    }
    const isKey = (event: KeyboardEvent) => event.key === 'Enter' || event.key === ' '
    const keydown = (event: KeyboardEvent) => {
      if (isKey(event) && !event.repeat) press()
    }
    const keyup = (event: KeyboardEvent) => {
      if (isKey(event)) release()
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('keydown', keydown)
    el.addEventListener('keyup', keyup)
    for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) el.addEventListener(type, release)
    cleanups.set(el, () => {
      clearTimeout(timer)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('keydown', keydown)
      el.removeEventListener('keyup', keyup)
      for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) el.removeEventListener(type, release)
    })
  },
  updated(el, binding) {
    mark(el, binding.value)
  },
  unmounted(el) {
    cleanups.get(el)?.()
  },
}
