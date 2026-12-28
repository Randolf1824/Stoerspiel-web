<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Filter and order in a sheet. A filter takes effect at once, so that the button can say how many exercises match.
import { computed } from 'vue'
import type { LibrarySort } from '../../../core/library/library'
import { t, tn } from '../../../i18n'
import AppSheet from '../../../ui/components/AppSheet.vue'
import PrimaryButton from '../../../ui/components/PrimaryButton.vue'
import Segments from '../../../ui/components/Segments.vue'
import SelectChip from '../../../ui/components/SelectChip.vue'
import { vPress } from '../../../ui/press'
import { FILTER_GROUPS, isFiltered, noFilters, toggled, type Filters } from './filters'

const props = defineProps<{
  open: boolean
  /** none for plans, which have nothing to filter */
  filters?: Filters
  /** none for the picker, which is always by name */
  sort?: LibrarySort
  /** exercises that match */
  count: number
}>()
const emit = defineEmits<{ close: []; change: [filters: Filters]; sort: [sort: LibrarySort] }>()

const title = computed(() => t(props.filters ? 'library_filter' : 'library_sort'))
// Plans have no category to sort by.
const orders = computed(() => (['name', 'category', 'modified'] as const)
  .filter((order) => props.filters !== undefined || order !== 'category')
  .map((order) => ({ value: order as LibrarySort, label: t(`sort_${order}`) })))
const chosen = (field: keyof Filters): readonly string[] => props.filters?.[field] ?? []
const label = (key: (v: never) => string, value: string) => t((key as (v: string) => string)(value))
</script>

<template>
  <AppSheet v-slot="{ close }" :open="open" :label="title" @close="emit('close')">
    <div class="flex items-center">
      <h2 class="min-w-0 flex-1 text-section">{{ title }}</h2>
      <button
        v-if="filters && sort && isFiltered(filters)"
        v-press
        type="button"
        class="min-h-12 rounded-md text-body-small text-mute underline"
        @click="emit('change', noFilters())"
      >
        {{ t('library_reset') }}
      </button>
    </div>
    <template v-if="filters">
      <div v-for="group in FILTER_GROUPS" :key="group.field" role="group" :aria-label="t(group.title)">
        <h3 class="pt-5 pb-2 text-label text-mute">{{ t(group.title) }}</h3>
        <div class="flex flex-wrap gap-x-2">
          <SelectChip
            v-for="value in group.values"
            :key="value"
            :label="label(group.key, value)"
            :icon="value"
            :selected="chosen(group.field).includes(value)"
            @click="emit('change', toggled(filters, group.field, value))"
          />
        </div>
      </div>
      <p class="pt-3 text-meta text-mute">{{ t('library_filter_hint') }}</p>
    </template>
    <template v-if="sort">
      <h3 v-if="filters" class="pt-5 pb-2 text-label text-mute">{{ t('library_sort') }}</h3>
      <Segments
        :class="!filters && 'pt-4'"
        :options="orders"
        :model-value="sort"
        :label="t('library_sort')"
        @update:model-value="emit('sort', $event)"
      />
    </template>
    <PrimaryButton class="mt-6 w-full" @click="close()">
      {{ filters ? tn('library_show_exercises', count) : t('editor_done') }}
    </PrimaryButton>
  </AppSheet>
</template>
