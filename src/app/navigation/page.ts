// SPDX-License-Identifier: GPL-3.0-or-later
// What a page can ask of the shell. Call these in setup().
import { computed, inject, onScopeDispose, shallowReactive, type ComputedRef, type InjectionKey } from 'vue'
import { useApp } from '../app'
import type { Navigator, PageGuard } from './navigator'
import type { MainTab } from './tabs'

export interface PageContext {
  /** null for the page of a tab */
  key: number | null
  /** set for the page of a tab */
  tab?: MainTab
}

export const PAGE: InjectionKey<PageContext> = Symbol('page')
export const NAVIGATOR: InjectionKey<Navigator> = Symbol('navigator')

/** Pages that have a bar at the lower edge, by key or tab name. */
export const bottomBars = shallowReactive(new Set<string>())

export interface PageNavigation {
  openExercise(id: string): void
  newExercise(): void
  openPlan(id: string): void
  newPlan(): void
  previewPlan(id: string): void
  sharePlan(id: string): void
  shareExercise(id: string): void
  openSchedule(): void
  scan(): void
  openLogEntry(uuid: string): void
  /** the same as a tap on the tab "Today" */
  showToday(): void
  /** call directly from the click: the browser only allows sound after one */
  startTraining(planId: string): void
}

function context(): { navigator: Navigator; page: PageContext } {
  const navigator = inject(NAVIGATOR)
  if (!navigator) throw new Error('outside of the shell')
  return { navigator, page: inject(PAGE, { key: null }) }
}

export function useNavigation(): PageNavigation {
  const { navigator, page } = context()
  const app = useApp()
  const open = (path: string) => void navigator.open(path, page.key)
  return {
    openExercise: (id) => open(`/exercises/${id}`),
    newExercise: () => open('/exercises/new'),
    openPlan: (id) => open(`/plans/${id}`),
    newPlan: () => open('/plans/new'),
    previewPlan: (id) => open(`/plans/${id}/preview`),
    sharePlan: (id) => open(`/share/plan/${id}`),
    shareExercise: (id) => open(`/share/exercise/${id}`),
    openSchedule: () => open('/schedule'),
    scan: () => open('/scan'),
    openLogEntry: (uuid) => open(`/log/${uuid}`),
    showToday: () => void navigator.selectTab('today'),
    startTraining: (planId) => void app.training.start(planId),
  }
}

export interface Page {
  /** leaves the page; `force` skips its guard, after saving or discarding */
  close(options?: { force?: boolean }): void
  /** false while another page lies over this one */
  isTop: ComputedRef<boolean>
}

export function usePage(): Page {
  const { navigator, page } = context()
  return {
    close: (options) => {
      if (page.key !== null) void navigator.close(page.key, options)
    },
    isTop: computed(() => (navigator.state.value.pages.at(-1)?.key ?? null) === page.key),
  }
}

/**
 * Asked before the page is left by "Back", a tap elsewhere or another page taking its place. `leave` returns true if
 * the page may go. Otherwise it shows its question and, on "Discard", calls `usePage().close({ force: true })`.
 */
export function useUnsavedGuard(leave: PageGuard['leave'], dirty?: PageGuard['dirty']): void {
  const { navigator, page } = context()
  const { key } = page
  if (key === null) return
  navigator.setGuard(key, { leave, dirty })
  onScopeDispose(() => navigator.setGuard(key, null))
}

/** Tells the shell that this page has a BottomBar, so that messages stay above it. */
export function useBottomBar(): void {
  const { navigator, page } = context()
  const id = String(page.key ?? page.tab ?? navigator.state.value.tab)
  bottomBars.add(id)
  onScopeDispose(() => bottomBars.delete(id))
}
