// SPDX-License-Identifier: GPL-3.0-or-later
// "Back" of the browser is "Back" of Android (SPEC 11.4): it closes what is open, and pages with unsaved changes
// can hold it back.
import { shallowRef } from 'vue'
import type { Router, RouterHistory } from 'vue-router'
import { closeTopOverlay } from '../../ui/overlays'
import { applyRoute, removedPages, type NavigationType, type PageEntry, type StackState } from './stack'
import { TAB_PATHS, type MainTab } from './tabs'

export interface PageGuard {
  /** true if the page may be left now; otherwise it asks, or closes something inside, and returns false */
  leave: () => boolean
  /** whether closing the browser tab would lose something */
  dirty?: () => boolean
}

const position = (): number => (window.history.state as { position?: number } | null)?.position ?? 0

export class Navigator {
  readonly state = shallowRef<StackState>({ tab: 'today', pages: [] })
  /** a result or a running training covers everything */
  covered: () => boolean = () => false
  private readonly guards = new Map<number, PageGuard>()
  private delta = 0
  private replacing = false
  private forced = false
  /** the app itself goes back; then nothing open is to be closed for it */
  private own = false
  private entered = false
  private keys = 0
  /** where the app was entered, and whether there is history of it below */
  private entry = { position: 0, below: false }

  constructor(private readonly router: Router, history: RouterHistory) {
    // Registered before the router listens, so it knows the direction when the guard runs.
    history.listen((_to, _from, info) => (this.delta = info.delta))
    this.entry = {
      position: position(),
      below: (window.history.state as { back?: unknown } | null)?.back != null,
    }
    router.beforeEach((to) => {
      const delta = this.delta
      const type: NavigationType = delta !== 0 ? 'pop' : this.replacing ? 'replace' : 'push'
      const forced = this.forced
      const own = this.own
      this.own = false
      this.delta = 0
      this.replacing = false
      this.forced = false
      if (forced) return true
      if (type === 'pop' && delta < 0 && !own && (closeTopOverlay() || this.covered())) return false
      const next = type === 'push' ? position() + 1 : position()
      const removed = removedPages(this.state.value, type, next, to.meta.tab !== undefined)
      return removed.every((page) => this.guards.get(page.key)?.leave() ?? true)
    })
    router.afterEach((to, _from, failure) => {
      if (failure) return
      const target = { path: to.path, tab: to.meta.tab, baseTab: to.meta.baseTab }
      this.state.value = applyRoute(this.state.value, target, position(), () => ++this.keys, !this.entered)
      this.entered = true
    })
  }

  setGuard(key: number, guard: PageGuard | null): void {
    if (guard) this.guards.set(key, guard)
    else this.guards.delete(key)
  }

  get dirty(): boolean {
    return [...this.guards.values()].some((guard) => guard.dirty?.() === true)
  }

  private get pages(): PageEntry[] {
    return this.state.value.pages
  }

  /**
   * `from` is the key of the page that opens, or null for a tab. From a tab a page replaces the one beside the list;
   * if that one has unsaved changes it asks first, and the tap is forgotten.
   */
  async open(path: string, from: number | null): Promise<void> {
    if (from !== null) {
      // Only the top page opens another one, so that two quick taps open one.
      if (this.pages.at(-1)?.key === from) await this.router.push(path)
      return
    }
    const first = this.pages[0]
    if (!first) {
      await this.router.push(path)
      return
    }
    if (first.path === path) return
    const above = this.pages[1]
    if (above && !(await this.close(above.key))) return
    this.replacing = true
    await this.router.replace(path)
  }

  /**
   * The import preview may open on the page the app was entered with. Without history below, "Back" would leave the
   * site instead of closing it (SPEC 11.4), so one entry is added.
   * @returns removes that entry again, unless "Back" has already done so
   */
  async holdBack(): Promise<() => void> {
    const at = position()
    const route = this.router.currentRoute.value
    if (at > this.entry.position || this.entry.below || route.meta.tab === undefined) return () => undefined
    await this.router.push({ path: route.path, force: true })
    return () => {
      if (position() !== at + 1) return
      this.own = true
      this.router.back()
    }
  }

  /** Closes the page and what lies over it; false if a page held it back. */
  close(key: number, options: { force?: boolean } = {}): Promise<boolean> {
    const page = this.pages.find((p) => p.key === key)
    if (!page) return Promise.resolve(true)
    this.forced = options.force === true
    return new Promise((resolve) => {
      const done = this.router.afterEach((_to, _from, failure) => {
        done()
        resolve(!failure)
      })
      if (page.position > this.entry.position || this.entry.below) {
        this.own = true
        this.router.go(page.position - position() - 1)
      } else {
        this.replacing = true
        void this.router.replace(TAB_PATHS[this.state.value.tab])
      }
    })
  }

  async selectTab(tab: MainTab): Promise<void> {
    const first = this.pages[0]
    if (first && !(await this.close(first.key))) return
    const current = this.state.value.tab
    if (tab === current) return
    // "Back" from any other tab leads to "Today", and from there out of the app.
    if (current === 'today') await this.router.push(TAB_PATHS[tab])
    else if (tab === 'today' && (window.history.state as { back?: unknown } | null)?.back === '/') {
      this.own = true
      this.router.back()
    } else {
      this.replacing = true
      await this.router.replace(TAB_PATHS[tab])
    }
  }

  /** An exercise or plan was deleted: its page beside the list closes without asking (SPEC 6.11). */
  closeDeleted(kind: 'exercise' | 'plan', id: string): void {
    const base = kind === 'exercise' ? `/exercises/${id}` : `/plans/${id}`
    // At any depth: an editor left open could save the deleted file anew.
    const page = this.pages.find((p) => p.path === base || p.path === `${base}/preview`)
    if (page) void this.close(page.key, { force: true })
  }
}
