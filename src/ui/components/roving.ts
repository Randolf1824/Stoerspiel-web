// SPDX-License-Identifier: GPL-3.0-or-later
// Arrow keys within a radio group or a tab list: moves to the neighbour, focuses and returns its index.

export function rovingKey(event: KeyboardEvent, index: number, count: number): number | null {
  const steps: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }
  const step = steps[event.key]
  let next: number
  if (step !== undefined) next = (index + step + count) % count
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = count - 1
  else return null
  event.preventDefault()
  const siblings = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>('button')
  siblings?.[next]?.focus()
  return next
}
