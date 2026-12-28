// SPDX-License-Identifier: GPL-3.0-or-later
// Design system: Meldung stays 4 s; SPEC 11.4: browser Back closes like Android Back.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTopOverlay, registerOverlay } from '../src/ui/overlays'
import { dismissSnackbar, pauseSnackbar, resumeSnackbar, showSnackbar, snackbar } from '../src/ui/snackbar'

describe('snackbar store', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    dismissSnackbar()
    vi.runAllTimers()
    vi.useRealTimers()
  })

  it('shows a message for 4 s and removes it after it has left', () => {
    showSnackbar('saved')
    expect(snackbar.current?.text).toBe('saved')
    vi.advanceTimersByTime(3999)
    expect(snackbar.visible).toBe(true)
    vi.advanceTimersByTime(1)
    expect(snackbar.visible).toBe(false)
    vi.advanceTimersByTime(150)
    expect(snackbar.current).toBeNull()
  })

  it('replaces the message and restarts the time', () => {
    showSnackbar('one', { durationMs: 1000 })
    vi.advanceTimersByTime(900)
    showSnackbar('two', { durationMs: 1000 })
    vi.advanceTimersByTime(900)
    expect(snackbar.current?.text).toBe('two')
    expect(snackbar.visible).toBe(true)
  })

  it('waits while it is in focus', () => {
    showSnackbar('one', { durationMs: 1000 })
    pauseSnackbar()
    vi.advanceTimersByTime(5000)
    expect(snackbar.visible).toBe(true)
    resumeSnackbar()
    vi.advanceTimersByTime(1000)
    expect(snackbar.visible).toBe(false)
  })
})

describe('overlay stack', () => {
  it('closes the topmost overlay first', () => {
    const closed: string[] = []
    const first = registerOverlay(() => closed.push('first'))
    const second = registerOverlay(() => closed.push('second'))
    expect(closeTopOverlay()).toBe(true)
    expect(closed).toEqual(['second'])
    second()
    expect(closeTopOverlay()).toBe(true)
    expect(closed).toEqual(['second', 'first'])
    first()
    expect(closeTopOverlay()).toBe(false)
  })
})
