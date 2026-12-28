// SPDX-License-Identifier: GPL-3.0-or-later
// The size of the window and of the text, for what the app decides by them (SPEC 6.1).
import { computed, onBeforeUnmount, ref } from 'vue'

export function useWindow() {
  const read = () => ({
    width: window.innerWidth,
    height: window.innerHeight,
    // A larger font of the browser is the "large type" of Android.
    fontScale: (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16,
  })
  const size = ref(read())
  const typing = () => document.activeElement?.matches('input, textarea') === true
  // An on-screen keyboard may make the window lower. That must not rearrange the page while something is typed: the
  // field would be built anew and lose the focus. A new width is a turned or resized window.
  const update = () => {
    const next = read()
    size.value = typing() && next.width === size.value.width ? { ...next, height: size.value.height } : next
  }
  // The focus has not left yet while the event runs.
  const left = () => setTimeout(update)
  window.addEventListener('resize', update)
  window.addEventListener('focusout', left)
  onBeforeUnmount(() => {
    window.removeEventListener('resize', update)
    window.removeEventListener('focusout', left)
  })
  /** too low for a header that stays, such as a phone held across */
  const low = computed(() => size.value.height < 480)
  const oneLine = computed(() =>
    low.value && size.value.width >= 600 + 300 * Math.max(0, size.value.fontScale - 1))
  const fontScale = computed(() => size.value.fontScale)
  return { low, oneLine, fontScale }
}
