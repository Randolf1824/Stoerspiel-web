<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { t } from '../../i18n'
import { haptic } from '../haptics'
import Icon from '../icons/Icon.vue'
import type { IconName } from '../icons/icons'
import { vPress } from '../press'

const props = defineProps<{
  label: string
  selected?: boolean
  icon?: IconName
  /** an active filter above a list; a tap removes it */
  removable?: boolean
}>()
const emit = defineEmits<{ click: [] }>()

function click() {
  if (!props.removable) haptic('tick')
  emit('click')
}
</script>

<template>
  <!-- 32 px seen, 48 px to touch. Filters only; forms use selection rows. -->
  <button
    type="button"
    :role="removable ? undefined : 'checkbox'"
    :aria-checked="removable ? undefined : Boolean(selected)"
    :aria-label="removable ? `${label}, ${t('library_remove_filter')}` : undefined"
    class="group inline-flex min-h-12 min-w-12 items-center outline-none"
    @click="click"
  >
    <span
      v-press
      role="presentation"
      class="inline-flex min-h-8 items-center gap-1.5 rounded-md border px-3 text-chip whitespace-nowrap
        transition-colors duration-150 group-focus-visible:outline-2 group-focus-visible:outline-ink"
      :class="selected ? 'border-ink shadow-[inset_0_0_0_0.5px_currentColor]' : 'border-rule'"
    >
      <Icon v-if="selected && !removable" name="check" :size="14" />
      <Icon v-if="icon" :name="icon" :size="16" />
      {{ label }}
      <Icon v-if="removable" name="close" :size="14" />
    </span>
  </button>
</template>
