// SPDX-License-Identifier: GPL-3.0-or-later
// Haptics of the design system (0011), only where the browser can vibrate (SPEC 11.4).

export type Haptic = 'confirm' | 'reject' | 'toggle' | 'tick' | 'long'

const PATTERNS: Record<Haptic, number | number[]> = {
  confirm: 20,
  reject: [30, 60, 30],
  toggle: 12,
  tick: 8,
  long: 40,
}

let enabled = true

/** The setting "haptics". */
export function setHapticsEnabled(value: boolean): void {
  enabled = value
}

export function haptic(kind: Haptic): void {
  if (enabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(PATTERNS[kind])
}
