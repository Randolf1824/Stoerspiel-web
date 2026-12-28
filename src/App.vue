<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The shell (the MainActivity and MainNavigation of Android): tabs that slide (design-projekt.md "Bewegung"), pages
// that slide in from the right and lie on each other, list and page side by side in a wide window (SPEC 6.11), and
// what covers everything.
import { computed, provide, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useApp } from './app/app'
import DataFolderUnavailable from './app/DataFolderUnavailable.vue'
import { bottomBars, NAVIGATOR } from './app/navigation/page'
import type { Navigator } from './app/navigation/navigator'
import { tabOffset } from './app/navigation/stack'
import { hasList, MAIN_TABS, type MainTab } from './app/navigation/tabs'
import PageHost from './app/PageHost.vue'
import Import from './app/pages/Import.vue'
import Result from './app/pages/Result.vue'
import Run from './app/pages/Run.vue'
import StarterOfferDialog from './app/StarterOfferDialog.vue'
import TrainingHint from './app/TrainingHint.vue'
import { TAB_PAGES } from './router'
import BottomNavigation from './ui/components/BottomNavigation.vue'
import NothingOpen from './ui/components/NothingOpen.vue'
import SnackbarHost from './ui/components/SnackbarHost.vue'
import { closeTopOverlay, registerOverlay } from './ui/overlays'
import { DESK, useMedia } from './ui/useMedia'

const props = defineProps<{ navigator: Navigator }>()
// It never changes.
const navigator = props.navigator
provide(NAVIGATOR, navigator)

const app = useApp()
const router = useRouter()

const wide = useMedia('(min-width: 840px) and (min-height: 480px)')
const desk = useMedia(DESK)

app.library.onDeleted(({ kind, id }) => navigator.closeDeleted(kind, id))

const tab = computed(() => navigator.state.value.tab)
const pages = computed(() =>
  navigator.state.value.pages.map((entry) => {
    const route = router.resolve(entry.path)
    const record = route.matched[0]!
    const fixed = record.props.default as object
    return { key: entry.key, component: record.components!.default, params: { ...fixed, ...route.params } }
  }))
const beside = computed(() => wide.value && hasList(tab.value))
/** pages that lie over the tabs, not beside them */
const covering = computed(() => pages.value.length > 0 && !beside.value)
/** on the desktop the sidebar stays in reach; elsewhere a page covers it */
const hidden = computed(() => covering.value && !desk.value)

// Only the two tabs of a change move; the others stay at their side.
const leaving = ref<MainTab | null>(null)
watch(tab, (_, before) => (leaving.value = before), { flush: 'sync' })
const moving = (name: MainTab) => name === tab.value || name === leaving.value

const result = computed(() => app.result.result.status === 'waiting')
const running = computed(() => !result.value && app.training.view.value !== null)
const importing = computed(() => !result.value && !running.value && app.imports.view.value !== null)
const unavailable = computed(() => app.dataFolder.state.value.status === 'unavailable')
navigator.covered = () => result.value || running.value

// A sheet or dialog is a window of its own and would lie over the form or the timer.
watch(() => result.value || running.value, (on) => {
  if (on) for (let i = 0; i < 4 && closeTopOverlay(); i++);
})
// "Back" closes the preview of an import.
let closeImport: (() => void) | undefined
watch(importing, (open) => {
  closeImport?.()
  closeImport = undefined
  if (!open) return
  const unregister = registerOverlay(() => app.imports.close())
  const held = navigator.holdBack()
  closeImport = () => {
    unregister()
    void held.then((release) => release())
  }
}, { immediate: true })

const snackbarOffset = computed(() => {
  const top = pages.value.at(-1)
  const nav = !wide.value && !covering.value ? 80 : 0
  const bar = bottomBars.has(String(top?.key ?? tab.value)) ? 81 : 0
  return nav + bar
})
</script>

<template>
  <template v-if="app.ready.value">
    <div class="relative h-dvh overflow-hidden" :inert="result || running || importing">
      <DataFolderUnavailable v-if="unavailable" />
      <template v-else>
        <div class="flex h-full flex-col wide:flex-row">
          <BottomNavigation
            class="transition-[translate] duration-250 ease-page"
            :class="hidden && '-translate-x-[33.333vw]'"
            :inert="hidden"
            :model-value="tab"
            @update:model-value="navigator.selectTab($event)"
          />
          <!-- "clip": the tabs waiting at the side cannot be scrolled into view. -->
          <main
            class="relative min-h-0 min-w-0 flex-1 overflow-clip transition-[translate] duration-250 ease-page"
            :class="hidden && '-translate-x-1/3'"
            :inert="covering"
          >
            <div v-if="beside && !desk && pages.length === 0" class="absolute inset-y-0 right-0 left-105">
              <NothingOpen />
            </div>
            <div
              v-for="name in MAIN_TABS"
              :key="name"
              class="absolute inset-0"
              :class="[
                moving(name) ? 'transition-[translate,visibility] duration-250 ease-page desk:transition-none' : '',
                name === tab ? 'visible' : 'invisible',
              ]"
              :style="{ translate: `${tabOffset(name, tab) * 100}% 0` }"
              :inert="name !== tab"
              :data-tab="name"
            >
              <div
                class="h-full overflow-y-auto"
                :class="[
                  wide && hasList(name) && !desk ? 'w-105 border-r border-rule' : '',
                  desk && hasList(name) && pages.length > 0 ? 'w-96 border-r border-rule' : '',
                  !(wide && hasList(name)) && !desk ? 'mx-auto w-full max-w-152' : '',
                ]"
              >
                <PageHost :component="TAB_PAGES[name]" :page-key="null" :tab="name" />
              </div>
            </div>
          </main>
        </div>
        <!--
          Pages: over everything, or beside the rail (96 px) and the list (420 px); on the desktop beside the sidebar
          (240 px) and, where there is one, its list (384 px).
        -->
        <div
          class="pointer-events-none absolute inset-y-0 right-0 overflow-hidden"
          :class="beside ? 'left-129 desk:left-156' : 'left-0 desk:left-60'"
        >
          <TransitionGroup
            enter-from-class="translate-x-full"
            leave-to-class="translate-x-full"
          >
            <div
              v-for="(page, index) in pages"
              :key="page.key"
              class="pointer-events-auto absolute inset-0 bg-bg transition-[translate] duration-250 ease-page"
              :class="index < pages.length - 1 && '-translate-x-1/3'"
              :inert="index < pages.length - 1"
            >
              <div
                class="@container h-full w-full max-w-152 overflow-x-hidden overflow-y-auto desk:max-w-none"
                :class="beside ? '' : 'mx-auto'"
              >
                <PageHost :component="page.component" :params="page.params" :page-key="page.key" />
              </div>
            </div>
          </TransitionGroup>
        </div>
        <StarterOfferDialog v-if="!result && !running && !importing" />
      </template>
    </div>
    <div v-if="importing" class="fixed inset-0 z-20 overflow-x-hidden overflow-y-auto bg-bg">
      <div class="mx-auto h-full w-full max-w-152 desk:max-w-200"><Import /></div>
    </div>
    <div v-if="running" class="fixed inset-0 z-30 overflow-y-auto bg-bg">
      <Run />
    </div>
    <div v-if="result" class="fixed inset-0 z-30 overflow-x-hidden overflow-y-auto bg-bg">
      <div class="mx-auto h-full w-full max-w-152 desk:max-w-none"><Result /></div>
    </div>
    <TrainingHint v-if="!result" />
    <SnackbarHost :offset="snackbarOffset" />
  </template>
</template>
