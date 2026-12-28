<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import Icon from '../icons/Icon.vue'
import type { IconName } from '../icons/icons'
import { vPress } from '../press'

withDefaults(
  defineProps<{
    title: string
    meta?: string
    metaIcon?: IconName
    clickable?: boolean
    /** false for the last row of a list */
    divider?: boolean
    /** the row whose page is open beside the list (wide window) */
    current?: boolean
    /** title in mute, for a faulty entry */
    muted?: boolean
    /** in a list wide enough (@3xl): a card with the picture on top */
    card?: boolean
    /** in a list wide enough (@3xl): title and meta side by side, as columns of a table */
    columns?: boolean
  }>(),
  { meta: '', metaIcon: undefined, clickable: true, divider: true },
)
const emit = defineEmits<{ click: [event: MouseEvent] }>()
</script>

<template>
  <!-- Actions stand outside the button of the row: buttons are never nested. -->
  <div class="flex items-center gap-2" :class="[
    divider && 'border-b border-rule',
    card && '@3xl:flex-col @3xl:items-stretch @3xl:rounded-md @3xl:border @3xl:border-rule @3xl:p-3',
  ]">
    <component
      :is="clickable ? 'button' : 'div'"
      v-press="clickable ? { kind: 'row' } : undefined"
      :type="clickable ? 'button' : undefined"
      :aria-current="current ? 'true' : undefined"
      class="flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2 text-left desk:aria-current:bg-ink/8 desk:-ml-3 desk:cursor-pointer
        desk:rounded-md desk:pl-3 desk:hover:bg-ink/4"
      :class="[card && '@3xl:flex-col @3xl:items-stretch', !$slots.actions && 'desk:-mr-3 desk:pr-3']"
      @click="clickable && emit('click', $event)"
    >
      <slot name="leading" />
      <span
        class="flex min-w-0 flex-1 flex-col gap-0.5"
        :class="columns && '@3xl:grid @3xl:grid-cols-2 @3xl:items-center @3xl:gap-6'"
      >
        <span class="text-body wrap-break-word" :class="muted && 'text-mute'">{{ title }}</span>
        <span v-if="meta" class="flex items-center gap-1 text-meta text-mute">
          <Icon v-if="metaIcon" :name="metaIcon" :size="16" />
          {{ meta }}
        </span>
        <slot name="details" />
      </span>
      <slot name="trailing" />
    </component>
    <slot name="actions" />
  </div>
</template>
