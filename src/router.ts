// SPDX-License-Identifier: GPL-3.0-or-later
// Every page has an address. The shell (App.vue) renders them itself, because pages lie on each other and the tabs
// stay built; there is no <RouterView>.
import type { Component } from 'vue'
import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import ExerciseEditor from './app/pages/ExerciseEditor.vue'
import Library from './app/pages/Library.vue'
import Log from './app/pages/Log.vue'
import LogEntry from './app/pages/LogEntry.vue'
import PlanEditor from './app/pages/PlanEditor.vue'
import PlanPreview from './app/pages/PlanPreview.vue'
import QrShare from './app/pages/QrShare.vue'
import Scan from './app/pages/Scan.vue'
import ScheduleEditor from './app/pages/ScheduleEditor.vue'
import Settings from './app/pages/Settings.vue'
import Today from './app/pages/Today.vue'
import { Navigator } from './app/navigation/navigator'
import { TAB_PATHS, type MainTab } from './app/navigation/tabs'

declare module 'vue-router' {
  interface RouteMeta {
    /** set for the four tabs */
    tab?: MainTab
    /** the tab below a page that was opened by its address */
    baseTab?: MainTab
  }
}

export const TAB_PAGES: Record<MainTab, Component> = { today: Today, library: Library, log: Log, settings: Settings }

const tabs: RouteRecordRaw[] = (Object.keys(TAB_PAGES) as MainTab[]).map((tab) =>
  ({ path: TAB_PATHS[tab], name: tab, component: TAB_PAGES[tab], meta: { tab } }))

const page = (path: string, name: string, component: Component, baseTab: MainTab, props: object = {}) =>
  ({ path, name, component, meta: { baseTab }, props }) as RouteRecordRaw

export const routes: RouteRecordRaw[] = [
  ...tabs,
  page('/exercises/new', 'exercise-new', ExerciseEditor, 'library'),
  page('/exercises/:id', 'exercise', ExerciseEditor, 'library'),
  page('/plans/new', 'plan-new', PlanEditor, 'library'),
  page('/plans/:id', 'plan', PlanEditor, 'library'),
  page('/plans/:id/preview', 'plan-preview', PlanPreview, 'today'),
  page('/schedule', 'schedule', ScheduleEditor, 'settings'),
  page('/share/plan/:id', 'share-plan', QrShare, 'library', { kind: 'plan' }),
  page('/share/exercise/:id', 'share-exercise', QrShare, 'library', { kind: 'exercise' }),
  page('/scan', 'scan', Scan, 'library'),
  page('/log/:uuid', 'log-entry', LogEntry, 'log'),
  { path: '/:unknown(.*)*', redirect: '/' },
]

export function createAppRouter() {
  const history = createWebHistory(import.meta.env.BASE_URL)
  const router = createRouter({ history, routes })
  return { router, navigator: new Navigator(router, history) }
}
