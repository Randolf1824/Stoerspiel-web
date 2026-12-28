<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The chosen exercise filters above a list, each removable, and "Clear all".
import { computed } from 'vue'
import { t } from '../../../i18n'
import SelectChip from '../../../ui/components/SelectChip.vue'
import { vPress } from '../../../ui/press'
import { FILTER_GROUPS, noFilters, toggled, type Filters } from './filters'

const props = defineProps<{ filters: Filters }>()
const emit = defineEmits<{ change: [filters: Filters] }>()

const chips = computed(() => FILTER_GROUPS.flatMap(({ field, values, key }) => {
  const chosen: readonly string[] = props.filters[field]
  return values.filter((value) => chosen.includes(value))
    .map((value) => ({ field, value, label: t((key as (v: string) => string)(value)) }))
}))
</script>

<template>
  <div class="flex flex-wrap items-center gap-2 pt-3">
    <SelectChip
      v-for="chip in chips"
      :key="chip.value"
      :label="chip.label"
      removable
      selected
      @click="emit('change', toggled(filters, chip.field, chip.value))"
    />
    <button
      v-press
      type="button"
      class="min-h-12 rounded-md px-2 text-body-small text-mute underline"
      @click="emit('change', noFilters())"
    >
      {{ t('library_clear_all') }}
    </button>
  </div>
</template>
