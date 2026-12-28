// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 6.0, 6.11, 11.4 and design-projekt.md "Bewegung": pages lie on each other over the tabs, "Back" removes them.
import { describe, expect, it } from 'vitest'
import { applyRoute, removedPages, tabOffset, type StackState } from '../src/app/navigation/stack'

const tab = (name: 'today' | 'library' | 'log' | 'settings') => ({ path: `/${name}`, tab: name })
const page = (path: string) => ({ path, baseTab: 'library' as const })

function walk(...steps: [Parameters<typeof applyRoute>[1], number][]): StackState {
  let key = 0
  return steps.reduce<StackState>((state, [to, position], i) => applyRoute(state, to, position, () => ++key, i === 0), {
    tab: 'today', pages: [],
  })
}

describe('page stack', () => {
  it('keeps the pages below, with their keys, while pages are pushed and popped', () => {
    const open = walk([tab('library'), 1], [page('/plans/p'), 2], [page('/exercises/a'), 3])
    expect(open.tab).toBe('library')
    expect(open.pages.map((p) => [p.path, p.key])).toEqual([['/plans/p', 1], ['/exercises/a', 2]])
    const back = applyRoute(open, page('/plans/p'), 2, () => 9)
    expect(back.pages.map((p) => p.key)).toEqual([1])
  })

  it('replaces the page at the same position and clears all pages at a tab', () => {
    const open = walk([page('/plans/p'), 2], [page('/plans/q'), 2])
    expect(open.pages.map((p) => p.path)).toEqual(['/plans/q'])
    expect(applyRoute(open, tab('log'), 1, () => 5)).toEqual({ tab: 'log', pages: [] })
  })

  it('starts a page opened by its address over its tab', () => {
    expect(walk([page('/plans/p'), 0]).tab).toBe('library')
  })

  it('keeps the tab below a page that is opened later, whatever it belongs to', () => {
    expect(walk([tab('today'), 0], [page('/plans/new'), 1]).tab).toBe('today')
  })

  it('names the pages a navigation removes, the top one first', () => {
    const open = walk([tab('library'), 1], [page('/plans/p'), 2], [page('/exercises/a'), 3])
    const paths = (...args: Parameters<typeof removedPages>) => removedPages(...args).map((p) => p.path)
    expect(paths(open, 'pop', 2, false)).toEqual(['/exercises/a'])
    expect(paths(open, 'pop', 1, true)).toEqual(['/exercises/a', '/plans/p'])
    expect(paths(open, 'replace', 3, false)).toEqual(['/exercises/a'])
    expect(paths(open, 'push', 4, false)).toEqual([])
    expect(paths(open, 'push', 4, true)).toEqual(['/exercises/a', '/plans/p'])
  })

  it('puts a tab further right to the right, and keeps it there until it is selected', () => {
    expect(tabOffset('settings', 'today')).toBe(1)
    expect(tabOffset('today', 'library')).toBe(-1)
    expect(tabOffset('log', 'log')).toBe(0)
  })
})
