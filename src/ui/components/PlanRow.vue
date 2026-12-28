<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import type { IconName } from '../icons/icons'
import ListRow from './ListRow.vue'
import MiniTable from './MiniTable.vue'

withDefaults(
  defineProps<{
    title: string
    meta?: string
    metaIcon?: IconName
    clickable?: boolean
    divider?: boolean
    current?: boolean
    muted?: boolean
    card?: boolean
    columns?: boolean
  }>(),
  { meta: '', metaIcon: undefined, clickable: true, divider: true },
)
const emit = defineEmits<{ click: [event: MouseEvent] }>()
</script>

<template>
  <ListRow v-bind="$props" @click="emit('click', $event)">
    <template #leading><slot name="leading"><MiniTable /></slot></template>
    <template v-if="$slots.details" #details><slot name="details" /></template>
    <template v-if="$slots.trailing" #trailing><slot name="trailing" /></template>
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
  </ListRow>
</template>
