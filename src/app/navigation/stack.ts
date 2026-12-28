// SPDX-License-Identifier: GPL-3.0-or-later
// The pages that lie over the tabs, derived from the history of the browser: push adds one, back removes it.
import { MAIN_TABS, type MainTab } from './tabs'

export interface PageEntry {
  /** of this visit; a page keeps it, and with it its state, as long as it is open */
  key: number
  /** position in the history of the browser */
  position: number
  path: string
}

export interface StackState { tab: MainTab; pages: PageEntry[] }

/** A route: a tab, or a page with the tab it belongs to. */
export interface Target { path: string; tab?: MainTab; baseTab?: MainTab }

/** `first`: the app was entered at this address. */
export function applyRoute(
  state: StackState, to: Target, position: number, newKey: () => number, first = false,
): StackState {
  if (to.tab) return { tab: to.tab, pages: [] }
  const same = state.pages.find((p) => p.position === position && p.path === to.path)
  const below = state.pages.filter((p) => p.position < position)
  // A page opened by its address lies over the tab it belongs to.
  const tab = first ? (to.baseTab ?? state.tab) : state.tab
  return { tab, pages: [...below, same ?? { key: newKey(), position, path: to.path }] }
}

export type NavigationType = 'push' | 'replace' | 'pop'

/** The pages that would be gone after a navigation to `position`, the top one first. */
export function removedPages(state: StackState, type: NavigationType, position: number, toTab: boolean): PageEntry[] {
  const removed = state.pages.filter((p) => {
    if (type === 'pop') return p.position > position
    if (toTab) return true
    return type === 'replace' && p.position >= position
  })
  return removed.reverse()
}

/** Where a tab lies: 0 in view, 1 one width to the right, -1 to the left. */
export const tabOffset = (tab: MainTab, selected: MainTab): number =>
  Math.sign(MAIN_TABS.indexOf(tab) - MAIN_TABS.indexOf(selected))
