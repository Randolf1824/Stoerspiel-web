// SPDX-License-Identifier: GPL-3.0-or-later
import { onBeforeUnmount, ref } from 'vue'

/** the desktop layout (SPEC 11.5); the same query as `desk:` in theme.css */
export const DESK = '(min-width: 1200px) and (min-height: 480px)'

/** whether a media query matches, kept up to date while the component lives */
export function useMedia(media: string) {
  const query = window.matchMedia(media)
  const matches = ref(query.matches)
  const changed = () => (matches.value = query.matches)
  query.addEventListener('change', changed)
  onBeforeUnmount(() => query.removeEventListener('change', changed))
  return matches
}
