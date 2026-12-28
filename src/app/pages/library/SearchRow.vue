<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The search field of a list, with the filter button where there are filters (SPEC 6.1).
import { t } from '../../../i18n'
import IconButton from '../../../ui/components/IconButton.vue'
import SearchField from '../../../ui/components/SearchField.vue'

defineProps<{ exercises: boolean; query: string }>()
const emit = defineEmits<{ search: [query: string]; sheet: []; focus: [focused: boolean] }>()
</script>

<template>
  <div class="flex items-center gap-2">
    <SearchField
      class="min-w-0 flex-1"
      :model-value="query"
      :hint="t(exercises ? 'library_search_exercises' : 'library_search_plans')"
      @update:model-value="emit('search', $event)"
      @focusin="emit('focus', true)"
      @focusout="emit('focus', false)"
    />
    <IconButton v-if="exercises" icon="filter" :label="t('library_filter')" @click="emit('sheet')" />
  </div>
</template>
