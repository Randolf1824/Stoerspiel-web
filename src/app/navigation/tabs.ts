// SPDX-License-Identifier: GPL-3.0-or-later
// The same as in BottomNavigation.vue, for code without a component.
export const MAIN_TABS = ['today', 'library', 'log', 'settings'] as const
export type MainTab = (typeof MAIN_TABS)[number]

export const TAB_PATHS: Record<MainTab, string> = {
  today: '/', library: '/library', log: '/log', settings: '/settings',
}

/** Tabs whose page stands beside their list in a wide window (SPEC 6.11). */
export const hasList = (tab: MainTab): boolean => tab === 'library' || tab === 'log'
