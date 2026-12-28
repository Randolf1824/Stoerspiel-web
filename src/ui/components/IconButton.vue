<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import Icon from '../icons/Icon.vue'
import type { IconName } from '../icons/icons'
import { vPress } from '../press'

withDefaults(
  defineProps<{
    icon: IconName
    /** what the button does, for screen readers and as tooltip */
    label: string
    /** 48, 56 or 64 px */
    size?: 'md' | 'lg' | 'control'
    outlined?: boolean
    disabled?: boolean
  }>(),
  { size: 'md', outlined: true },
)
const emit = defineEmits<{ click: [event: MouseEvent] }>()
</script>

<template>
  <button
    v-press="{ scale: true }"
    type="button"
    :aria-label="label"
    :title="label"
    :disabled="disabled"
    class="inline-flex shrink-0 items-center justify-center rounded-md"
    :class="[
      size === 'control' ? 'size-16' : size === 'lg' ? 'size-14' : 'size-12',
      outlined && 'border border-rule',
    ]"
    @click="emit('click', $event)"
  >
    <Icon :name="icon" :size="22" />
  </button>
</template>
