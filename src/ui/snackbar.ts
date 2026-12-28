// SPDX-License-Identifier: GPL-3.0-or-later
// Meldung of the design system: the result of an action, 4 s, one at a time.
import { reactive } from 'vue'

export interface SnackbarOptions {
  actionLabel?: string
  onAction?: () => void
  durationMs?: number
  /** shown with a warning icon, never in red */
  error?: boolean
}

export interface SnackbarMessage extends SnackbarOptions {
  id: number
  text: string
}

const DURATION_MS = 4000
const LEAVE_MS = 150

export const snackbar = reactive<{ current: SnackbarMessage | null; visible: boolean }>({
  current: null,
  visible: false,
})

let nextId = 0
let timer: ReturnType<typeof setTimeout> | undefined

function arm(): void {
  clearTimeout(timer)
  timer = setTimeout(dismissSnackbar, snackbar.current?.durationMs ?? DURATION_MS)
}

export function showSnackbar(text: string, options: SnackbarOptions = {}): void {
  snackbar.current = { ...options, id: ++nextId, text }
  snackbar.visible = true
  arm()
}

export function dismissSnackbar(): void {
  clearTimeout(timer)
  if (!snackbar.visible) return
  snackbar.visible = false
  timer = setTimeout(() => (snackbar.current = null), LEAVE_MS)
}

/** While the pointer or the keyboard is on the message. */
export function pauseSnackbar(): void {
  if (snackbar.visible) clearTimeout(timer)
}

export function resumeSnackbar(): void {
  if (snackbar.visible) arm()
}
