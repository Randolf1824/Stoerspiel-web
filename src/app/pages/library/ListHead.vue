<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Search, filters, count and order above a list (SPEC 6.1).
import type { LibrarySort } from '../../../core/library/library'
import { t, tn } from '../../../i18n'
import Icon from '../../../ui/icons/Icon.vue'
import { vPress } from '../../../ui/press'
import ActiveFilters from './ActiveFilters.vue'
import { isFiltered, type Filters } from './filters'
import SearchRow from './SearchRow.vue'

defineProps<{
  exercises: boolean
  query: string
  filters: Filters
  count: number
  sort: LibrarySort
  /** where the search field stands beside the tabs instead */
  hideSearch?: boolean
}>()
const emit = defineEmits<{
  search: [query: string]
  change: [filters: Filters]
  sheet: []
  focus: [focused: boolean]
}>()
</script>

<template>
  <div class="@3xl:flex @3xl:flex-wrap @3xl:items-center @3xl:gap-x-6">
    <SearchRow
      v-if="!hideSearch"
      class="pt-5 @3xl:w-96"
      :exercises="exercises"
      :query="query"
      @search="emit('search', $event)"
      @sheet="emit('sheet')"
      @focus="emit('focus', $event)"
    />
    <ActiveFilters v-if="exercises && isFiltered(filters)" :filters="filters" @change="emit('change', $event)" />
    <div class="flex items-center border-b border-rule pt-3 @3xl:order-last @3xl:w-full">
      <p class="min-w-0 flex-1 text-meta text-mute" role="status">
        {{ tn(exercises ? 'library_exercise_count' : 'library_plan_count', count) }}
      </p>
      <button
        v-press
        type="button"
        class="flex min-h-12 items-center gap-1.5 rounded-md px-2 text-body-small"
        @click="emit('sheet')"
      >
        <Icon name="sort" :size="18" />{{ t(`sort_${sort}`) }}
      </button>
    </div>
  </div>
</template>
