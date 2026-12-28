// SPDX-License-Identifier: GPL-3.0-or-later
// The size of an element while it is shown.
import { onBeforeUnmount, onMounted, shallowRef, type ShallowRef } from 'vue'
import type { Size } from './viewport'

export function useElementSize(element: Readonly<ShallowRef<Element | null>>, wanted = true) {
  const size = shallowRef<Size>({ width: 0, height: 0 })
  let observer: ResizeObserver | undefined
  const measure = () => {
    const box = element.value?.getBoundingClientRect()
    if (box) size.value = { width: box.width, height: box.height }
  }
  onMounted(() => {
    if (!wanted || !element.value) return
    measure()
    if (typeof ResizeObserver === 'undefined') return
    observer = new ResizeObserver(measure)
    observer.observe(element.value)
  })
  onBeforeUnmount(() => observer?.disconnect())
  return size
}
