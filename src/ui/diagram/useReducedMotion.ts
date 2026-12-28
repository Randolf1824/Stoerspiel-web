// SPDX-License-Identifier: GPL-3.0-or-later
// "Reduce motion" of the system: no ball, no sliding (SPEC 6.3).
import { onBeforeUnmount, ref } from 'vue'

export function useReducedMotion(wanted = true) {
  const query =
    wanted && typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined
  const reduced = ref(query?.matches ?? false)
  const update = () => (reduced.value = query?.matches ?? false)
  query?.addEventListener('change', update)
  onBeforeUnmount(() => query?.removeEventListener('change', update))
  return reduced
}
