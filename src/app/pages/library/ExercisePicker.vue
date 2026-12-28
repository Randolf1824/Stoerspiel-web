<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Exercises of the library are chosen and added to a plan (SPEC 6.4; ExercisePicker.kt of the app). Lies over the
// plan editor while it is mounted.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from 'vue'
import { MAX_ENTRIES } from '../../../core/editing/planForm'
import { clockTime, effectiveDuration, queryExercises, type Listed } from '../../../core/library/library'
import type { Exercise } from '../../../core/model'
import { locale, t, tn } from '../../../i18n'
import BottomBar from '../../../ui/components/BottomBar.vue'
import CheckBoxMark from '../../../ui/components/CheckBoxMark.vue'
import EmptyState from '../../../ui/components/EmptyState.vue'
import IconButton from '../../../ui/components/IconButton.vue'
import Notice from '../../../ui/components/Notice.vue'
import PageHeader from '../../../ui/components/PageHeader.vue'
import PrimaryButton from '../../../ui/components/PrimaryButton.vue'
import SearchField from '../../../ui/components/SearchField.vue'
import Icon from '../../../ui/icons/Icon.vue'
import { registerOverlay } from '../../../ui/overlays'
import { vPress } from '../../../ui/press'
import ActiveFilters from './ActiveFilters.vue'
import { asQuery, isFiltered, noFilters, type Filters } from './filters'
import FilterSheet from './FilterSheet.vue'

const props = defineProps<{
  exercises: Listed<Exercise>[]
  /** entries the plan has already */
  taken: number
}>()
const emit = defineEmits<{ add: [ids: string[]]; close: [] }>()

const query = ref('')
const filters = shallowRef<Filters>(noFilters())
const filtersOpen = ref(false)
/** in the order they were chosen, which is the order they are added in */
const picked = ref<string[]>([])

const rows = computed(() =>
  queryExercises(props.exercises, asQuery(filters.value, query.value), 'name', locale.value).map((l) => l.item))
const full = computed(() => props.taken + picked.value.length >= MAX_ENTRIES)
const filtered = computed(() => isFiltered(filters.value))
const emptyText = computed(() => {
  if (query.value && filtered.value) return t('empty_search_filters', query.value)
  if (query.value) return t('empty_search', query.value)
  return t(filtered.value ? 'empty_filters' : 'empty_exercises')
})

function toggle(id: string) {
  if (picked.value.includes(id)) picked.value = picked.value.filter((other) => other !== id)
  else if (!full.value) picked.value = [...picked.value, id]
}

// "Back" of the browser closes this page, not the plan.
let unregister: (() => void) | undefined
let opener: HTMLElement | null = null
const root = useTemplateRef<HTMLElement>('root')
onMounted(() => {
  unregister = registerOverlay(() => emit('close'))
  opener = document.activeElement as HTMLElement | null
  root.value?.focus({ preventScroll: true })
})
onBeforeUnmount(() => {
  unregister?.()
  // Once the plan below is no longer inert.
  const back = opener
  setTimeout(() => back?.isConnected && back.focus({ preventScroll: true }))
})
</script>

<template>
  <div
    ref="root"
    tabindex="-1"
    class="absolute inset-0 z-20 flex flex-col bg-bg desk:px-[max(0px,calc((100%-75rem)/2))]"
    role="group"
    :aria-label="t('picker_title')"
    data-picker
    @keydown.esc="emit('close')"
  >
    <PageHeader class="shrink-0" :title="t('picker_title')" @back="emit('close')" />
    <div class="flex shrink-0 items-center gap-2 px-6 pt-4 desk:px-10 desk:pb-3">
      <SearchField v-model="query" class="min-w-0 flex-1" :hint="t('library_search_exercises')" />
      <IconButton icon="filter" :label="t('library_filter')" @click="filtersOpen = true" />
    </div>
    <div class="min-h-0 flex-1 overflow-y-auto px-6 desk:px-(--column)">
      <ActiveFilters v-if="filtered" :filters="filters" @change="filters = $event" />
      <Notice v-if="full">{{ t('picker_full', MAX_ENTRIES) }}</Notice>
      <div class="@3xl:grid @3xl:grid-cols-2 @3xl:content-start @3xl:gap-x-8">
      <button
        v-for="exercise in rows"
        :key="exercise.id"
        v-press="{ kind: 'row' }"
        type="button"
        role="checkbox"
        :aria-checked="picked.includes(exercise.id)"
        class="flex min-h-16 w-full items-center gap-3 border-b border-rule py-2 text-left"
        :data-id="exercise.id"
        @click="toggle(exercise.id)"
      >
        <CheckBoxMark :checked="picked.includes(exercise.id)" />
        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
          <span class="text-body wrap-break-word">{{ exercise.name }}</span>
          <span class="flex items-center gap-1 text-meta text-mute">
            <Icon :name="exercise.category" :size="16" />{{ t(`category_${exercise.category}`) }}
          </span>
        </span>
        <span class="text-body-small text-mute">{{ clockTime(effectiveDuration(exercise)) }}</span>
      </button>
      </div>
      <EmptyState
        v-if="rows.length === 0"
        class="my-5"
        :title="t(filtered || query ? 'library_no_match' : 'library_no_exercises')"
        :text="emptyText"
      />
    </div>
    <BottomBar>
      <PrimaryButton
        class="w-full"
        haptics="confirm"
        :disabled="picked.length === 0"
        data-add
        @click="emit('add', picked)"
      >
        {{ picked.length === 0 ? t('picker_title') : tn('picker_add', picked.length) }}
      </PrimaryButton>
    </BottomBar>
    <FilterSheet
      :open="filtersOpen"
      :filters="filters"
      :count="rows.length"
      @change="filters = $event"
      @close="filtersOpen = false"
    />
  </div>
</template>
