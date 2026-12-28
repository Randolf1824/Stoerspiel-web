<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Exercises and plans of the data folder (SPEC 6.1; LibraryScreen.kt and LibraryViewModel.kt of the app).
import { computed, inject, reactive, ref, shallowRef, useTemplateRef } from 'vue'
import { emptyDiagram } from '../../core/diagram/edit'
import {
  clockTime, effectiveDuration, queryExercises, queryPlans, type LibrarySort, type Listed,
} from '../../core/library/library'
import type { Exercise, Plan, Weekday } from '../../core/model'
import { locale, t } from '../../i18n'
import AppDialog from '../../ui/components/AppDialog.vue'
import AppSheet from '../../ui/components/AppSheet.vue'
import EmptyState from '../../ui/components/EmptyState.vue'
import IconButton from '../../ui/components/IconButton.vue'
import Notice from '../../ui/components/Notice.vue'
import OutlineButton from '../../ui/components/OutlineButton.vue'
import PlanRow from '../../ui/components/PlanRow.vue'
import SheetHeader from '../../ui/components/SheetHeader.vue'
import Tabs from '../../ui/components/Tabs.vue'
import DiagramView from '../../ui/diagram/DiagramView.vue'
import Icon from '../../ui/icons/Icon.vue'
import { vPress } from '../../ui/press'
import { DESK, useMedia } from '../../ui/useMedia'
import { useApp } from '../app'
import type { LibraryFile } from '../library/library'
import { NAVIGATOR, useNavigation } from '../navigation/page'
import { asQuery, isFiltered, noFilters, type Filters } from './library/filters'
import FilterSheet from './library/FilterSheet.vue'
import ListHead from './library/ListHead.vue'
import { brokenRows } from './library/rows'
import SearchRow from './library/SearchRow.vue'
import SmallButton from './library/SmallButton.vue'
import { useWindow } from './library/useWindow'

type Tab = 'exercises' | 'plans'
const TABS: Tab[] = ['exercises', 'plans']

const app = useApp()
const nav = useNavigation()
const navigator = inject(NAVIGATOR)
/** the row whose page is open beside the list */
const open = computed(() => navigator?.state.value.pages[0]?.path)
const { low, oneLine, fontScale } = useWindow()
const largeText = computed(() => fontScale.value >= 1.4)
const noDiagram = emptyDiagram()
const desk = useMedia(DESK)
/** on the desktop the search field stands beside the tabs (SPEC 11.5) */
const hoisted = computed(() => desk.value && !low.value)

const tab = ref<Tab>('exercises')
const query = ref('')
const filters = shallowRef<Filters>(noFilters())
const sort = ref<LibrarySort>('name')
const sheetOpen = ref(false)
const receiving = ref(false)
const searching = ref(false)
let leftSearch: ReturnType<typeof setTimeout> | undefined
// The heading comes back a moment after the field is left: at once it would move what is being tapped.
function searchFocus(focused: boolean) {
  clearTimeout(leftSearch)
  if (focused) searching.value = true
  else leftSearch = setTimeout(() => (searching.value = false), 200)
}
// Above the keyboard of a low window there is room for the search field only if the heading steps back.
const typing = computed(() => low.value && searching.value && window.matchMedia?.('(pointer: coarse)').matches)

const state = computed(() => app.library.state.value)
const library = computed(() => app.library.library.value)

function listed<T extends Exercise | Plan>(files: readonly LibraryFile<T>[] | undefined): Listed<T>[] {
  return (files ?? []).flatMap((file) => (file.status === 'valid'
    ? [{ item: file.document, fileName: file.fileName, lastModified: file.lastModified }]
    : []))
}

const exerciseRows = computed(() => queryExercises(
  listed(library.value?.exercises), asQuery(filters.value, query.value), sort.value, locale.value,
).map(({ item }) => item))
const planRows = computed(() => {
  const known = app.library.exercisesById.value
  return queryPlans(listed(library.value?.plans), query.value, sort.value, locale.value).map(({ item }) => ({
    plan: item,
    missing: new Set(item.entries.map((e) => e.exercise).filter((id) => !known.has(id))).size,
  }))
})
const broken = computed(() => ({
  exercises: brokenRows(library.value?.exercises ?? []),
  plans: brokenRows(library.value?.plans ?? []),
}))
const counts = computed(() => ({ exercises: exerciseRows.value.length, plans: planRows.value.length }))

const narrowed = (of: Tab) => query.value !== '' || (of === 'exercises' && isFiltered(filters.value))
const emptyShown = (of: Tab) => counts.value[of] === 0 && (narrowed(of) || broken.value[of].length === 0)

function emptyTitle(of: Tab) {
  if (narrowed(of)) return t('library_no_match')
  return t(of === 'exercises' ? 'library_no_exercises' : 'library_no_plans')
}

function emptyText(of: Tab) {
  const filtered = of === 'exercises' && isFiltered(filters.value)
  if (query.value && filtered) return t('empty_search_filters', query.value)
  if (query.value) return t('empty_search', query.value)
  if (filtered) return t('empty_filters')
  return t(of === 'exercises' ? 'empty_exercises' : 'today_empty_text')
}

// Questions before copying and deleting. The text stays while the dialog fades out.
interface Question {
  kind: 'copy' | 'delete' | 'deletePlan'
  id: string
  name: string
  usedBy: string[]
  days: Weekday[]
}
const question = shallowRef<Question | null>(null)
const asking = ref(false)
const failure = reactive<Record<Tab, string>>({ exercises: '', plans: '' })

function ask(kind: Question['kind'], document: Exercise | Plan) {
  question.value = {
    kind,
    id: document.id,
    name: document.name,
    usedBy: kind === 'delete' ? app.library.plansUsing(document.id).map((p) => p.name) : [],
    days: kind === 'deletePlan' ? app.library.daysOf(document.id) : [],
  }
  failure.exercises = ''
  failure.plans = ''
  asking.value = true
}

const dialogTitle = computed(() => {
  const kind = question.value?.kind
  return t(kind === 'copy' ? 'copy_title' : kind === 'deletePlan' ? 'plan_delete_title' : 'delete_title')
})

async function confirmed() {
  const current = question.value
  if (!asking.value || !current) return
  // Gone before the work starts, so that a second tap finds nothing to confirm.
  asking.value = false
  if (current.kind === 'copy') {
    if (!(await app.library.copyExercise(current.id, t('editor_copy_suffix')))) {
      failure.exercises = 'library_copy_failed'
    }
  } else if (current.kind === 'delete') {
    if (!(await app.library.deleteExercise(current.id))) failure.exercises = 'library_delete_failed'
  } else if (!(await app.library.deletePlan(current.id))) {
    failure.plans = 'plan_delete_failed'
  }
}

const fileInput = useTemplateRef<HTMLInputElement>('fileInput')

function openFile(close: () => void) {
  // In the click itself: the browser opens the chooser only then.
  fileInput.value?.click()
  close()
}

function picked(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) void app.imports.offerFile(file)
  input.value = ''
}
</script>

<template>
  <div class="@container flex h-full flex-col"
    :class="typing ? 'pt-0' : 'pt-6 desk:pt-8'">
    <template v-if="!typing">
      <div class="flex shrink-0 flex-wrap items-center px-6 @3xl:px-10 desk:@3xl:px-(--column)">
        <!-- With large type the buttons move below rather than breaking the word. -->
        <h1
          class="text-[length:min(var(--text-title),10.5vw)] leading-[1.15] font-[640] tracking-[-0.01em]"
          :class="!oneLine && 'min-w-min flex-1'"
        >
          {{ t('library_title') }}
        </h1>
        <Tabs
          v-if="oneLine"
          v-model="tab"
          class="mx-4 min-w-0 flex-1"
          id-prefix="library"
          :label="t('library_title')"
          :tabs="TABS.map((value) => ({ value, label: t(`library_tab_${value}`) }))"
        />
        <template v-if="state.status === 'ready'">
          <IconButton class="mr-3" icon="receive" :label="t('import_receive')" @click="receiving = true" />
          <IconButton
            icon="plus"
            :label="t(tab === 'exercises' ? 'library_new_exercise' : 'library_new_plan')"
            @click="tab === 'exercises' ? nav.newExercise() : nav.newPlan()"
          />
        </template>
      </div>
      <!-- Stacked while the list is narrow, one row where it has the width. -->
      <div
        v-if="!oneLine"
        :class="hoisted ? 'mt-4 flex shrink-0 flex-col @3xl:mx-(--column) @3xl:flex-row @3xl:items-center @3xl:gap-6'
          : 'contents'"
      >
        <Tabs
          v-model="tab"
          :class="hoisted ? '@3xl:w-80 @3xl:shrink-0' : 'mt-4 shrink-0 @3xl:mx-10 @3xl:max-w-sm'"
          id-prefix="library"
          :label="t('library_title')"
          :tabs="TABS.map((value) => ({ value, label: t(`library_tab_${value}`) }))"
        />
        <SearchRow
          v-if="hoisted && state.status === 'ready'"
          class="px-6 pt-3 @3xl:w-104 @3xl:px-0 @3xl:pt-0"
          :exercises="tab === 'exercises'"
          :query="query"
          @search="query = $event"
          @sheet="sheetOpen = true"
        />
      </div>
    </template>

    <Notice v-if="state.status === 'failed'" class="p-6">{{ t('library_failed') }}</Notice>
    <template v-else-if="state.status === 'ready'">
      <Notice v-if="failure[tab]" class="shrink-0 px-6 pt-3" role="alert">{{ t(failure[tab]) }}</Notice>
      <!-- The lists of both tabs lie side by side and slide with the tab indicator. -->
      <!-- "clip": nothing can scroll the hidden list into view. -->
      <div class="relative min-h-0 flex-1 overflow-clip">
        <section
          v-for="(name, index) in TABS"
          :id="`library-panel-${name}`"
          :key="name"
          role="tabpanel"
          :aria-labelledby="`library-tab-${name}`"
          class="@container absolute inset-0 flex flex-col transition-[translate,visibility] duration-250 ease-page"
          :class="name === tab ? 'visible' : 'invisible'"
          :style="{ translate: `${(index - TABS.indexOf(tab)) * 100}% 0` }"
          :inert="name !== tab"
          :data-panel="name"
        >
          <!-- Search, filters and order stay; only the list scrolls, except in a low window (SPEC 6.1). -->
          <ListHead
            v-if="!low"
            class="shrink-0 px-6 @3xl:px-10 desk:@3xl:px-(--column)"
            :exercises="name === 'exercises'"
            :query="query"
            :filters="filters"
            :count="counts[name]"
            :sort="sort"
            :hide-search="hoisted"
            @search="query = $event"
            @change="filters = $event"
            @sheet="sheetOpen = true"
            @focus="searchFocus"
          />
          <div class="min-h-0 flex-1 overflow-y-auto px-6 pb-4 @3xl:px-10 desk:@3xl:px-(--column)">
            <ListHead
              v-if="low"
              :exercises="name === 'exercises'"
              :query="query"
              :filters="filters"
              :count="counts[name]"
              :sort="sort"
              :hide-search="hoisted"
              @search="query = $event"
              @change="filters = $event"
              @sheet="sheetOpen = true"
              @focus="searchFocus"
            />
            <!-- Broken files always on top; search and filters do not hide them. -->
            <div
              v-for="row in broken[name]"
              :key="row.fileName"
              class="flex gap-2 border-b border-rule py-3"
              data-broken
            >
              <Icon name="warning" :label="t('library_broken')" />
              <div class="min-w-0 flex-1 wrap-anywhere">
                <p class="text-body">{{ row.fileName }}</p>
                <p v-for="line in row.lines" :key="line" class="text-meta">{{ line }}</p>
              </div>
            </div>
            <!-- A grid of cards where the list has the whole width of the desktop. -->
            <div
              v-if="name === 'exercises'"
              class="@3xl:grid @3xl:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] @3xl:gap-4 @3xl:pt-4"
            >
              <PlanRow
                v-for="exercise in exerciseRows"
                :key="exercise.id"
                card
                :class="largeText && 'flex-wrap'"
                :title="exercise.name"
                :meta="`${t(`category_${exercise.category}`)} · ${clockTime(effectiveDuration(exercise))}`"
                :meta-icon="exercise.category"
                :data-id="exercise.id"
                :current="open === `/exercises/${exercise.id}`"
                @click="nav.openExercise(exercise.id)"
              >
                <template #leading>
                  <DiagramView
                    class="h-14 w-10 shrink-0 @3xl:h-44 @3xl:w-full"
                    :diagram="exercise.diagram ?? noDiagram"
                    thumbnail
                  />
                </template>
                <template #actions>
                  <!-- The targets reach over the gap and into the page margin, so that the name keeps its room. -->
                  <div
                    class="flex shrink-0"
                    :class="largeText ? 'w-full justify-end' : '-mr-3 -ml-3 @3xl:mx-0 @3xl:justify-end'"
                  >
                    <SmallButton
                      icon="share"
                      :label="t('library_share', exercise.name)"
                      @click="nav.shareExercise(exercise.id)"
                    />
                    <SmallButton icon="copy" :label="t('library_copy', exercise.name)" @click="ask('copy', exercise)" />
                    <SmallButton
                      icon="bin"
                      :label="t('library_delete', exercise.name)"
                      @click="ask('delete', exercise)"
                    />
                  </div>
                </template>
              </PlanRow>
            </div>
            <div v-else class="@3xl:grid @3xl:grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] @3xl:gap-4 @3xl:pt-4">
              <PlanRow
                v-for="{ plan, missing } in planRows"
                :key="plan.id"
                card
                :class="largeText && 'flex-wrap'"
                :title="plan.name"
                :meta="t('library_entries', plan.entries.length)"
                :data-id="plan.id"
                :current="open === `/plans/${plan.id}`"
                @click="nav.openPlan(plan.id)"
              >
                <template v-if="missing > 0" #details>
                  <span class="flex gap-2 text-body-small">
                    <Icon name="warning" />{{ t('library_missing', missing) }}
                  </span>
                </template>
                <template #actions>
                  <div
                    class="flex shrink-0"
                    :class="largeText ? 'w-full justify-end' : '-mr-3 -ml-3 @3xl:mx-0 @3xl:justify-end'"
                  >
                    <!-- A plan with a missing exercise cannot be sent (SPEC 4.7). -->
                    <SmallButton
                      v-if="missing === 0"
                      icon="share"
                      :label="t('library_share', plan.name)"
                      @click="nav.sharePlan(plan.id)"
                    />
                    <SmallButton icon="bin" :label="t('library_delete', plan.name)" @click="ask('deletePlan', plan)" />
                  </div>
                </template>
              </PlanRow>
            </div>
            <EmptyState v-if="emptyShown(name)" class="my-5" :title="emptyTitle(name)" :text="emptyText(name)">
              <OutlineButton
                v-if="name === 'exercises' && isFiltered(filters)"
                class="mt-2 w-full"
                icon="close"
                @click="filters = noFilters()"
              >
                {{ t('library_clear_filters') }}
              </OutlineButton>
            </EmptyState>
          </div>
        </section>
      </div>
    </template>

    <FilterSheet
      :open="sheetOpen"
      :filters="tab === 'exercises' ? filters : undefined"
      :sort="sort"
      :count="counts[tab]"
      @change="filters = $event"
      @sort="sort = $event"
      @close="sheetOpen = false"
    />

    <AppSheet v-slot="{ close }" :open="receiving" :label="t('import_receive')" @close="receiving = false">
      <SheetHeader :title="t('import_receive')" />
      <button
        v-press="{ kind: 'row' }"
        type="button"
        class="flex min-h-16 w-full items-center border-t border-rule text-left text-body"
        @click="close(() => nav.scan())"
      >
        {{ t('import_scan') }}
      </button>
      <button
        v-press="{ kind: 'row' }"
        type="button"
        class="flex min-h-16 w-full items-center border-t border-rule text-left text-body"
        @click="openFile(() => void close())"
      >
        {{ t('import_open_file') }}
      </button>
    </AppSheet>
    <input ref="fileInput" type="file" accept=".json,application/json" class="hidden" @change="picked" />

    <AppDialog
      :open="asking"
      :title="dialogTitle"
      :confirm-text="t(question?.kind === 'copy' ? 'copy_confirm' : 'delete_confirm')"
      :cancel-text="t('editor_cancel')"
      :confirm-haptics="question?.kind === 'copy' ? undefined : 'reject'"
      @confirm="confirmed"
      @cancel="asking = false"
    >
      <div v-if="question" class="flex flex-col gap-3">
        <p v-if="question.kind === 'copy'">
          {{ t('copy_text', `${question.name} ${t('editor_copy_suffix')}`) }}
        </p>
        <template v-else>
          <p>{{ t('delete_text', question.name) }}</p>
          <Notice v-if="question.days.length > 0">
            {{ t('plan_delete_days', question.days.map((day) => t(`weekday_${day}`)).join(', ')) }}
          </Notice>
          <Notice v-if="question.usedBy.length > 0">{{ t('delete_used', question.usedBy.join(', ')) }}</Notice>
        </template>
      </div>
    </AppDialog>
  </div>
</template>
