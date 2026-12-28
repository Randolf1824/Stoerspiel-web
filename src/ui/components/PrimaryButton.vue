<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { haptic, type Haptic } from '../haptics'
import Icon from '../icons/Icon.vue'
import type { IconName } from '../icons/icons'
import { vPress } from '../press'

const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary'
    icon?: IconName
    /** 56 px, or 64 px for the controls of a training */
    size?: 'default' | 'control'
    /** on a table it is light with dark text in both modes */
    onTable?: boolean
    disabled?: boolean
    type?: 'button' | 'submit'
    haptics?: Haptic
  }>(),
  { variant: 'primary', icon: undefined, size: 'default', type: 'button', haptics: undefined },
)
const emit = defineEmits<{ click: [event: MouseEvent] }>()

function click(event: MouseEvent) {
  if (props.haptics) haptic(props.haptics)
  emit('click', event)
}
</script>

<template>
  <button
    v-press="{ scale: true }"
    :type="type"
    :disabled="disabled"
    class="inline-flex items-center justify-center gap-2.5 rounded-md px-6 py-2 text-center text-button"
    :class="[
      size === 'control' ? 'min-h-16' : 'min-h-14',
      variant === 'secondary'
        ? onTable ? 'border border-table-line text-table-line' : 'border border-rule text-ink'
        : onTable ? 'bg-table-line text-table-ink' : 'bg-button-bg text-button-fg',
    ]"
    @click="click"
  >
    <Icon v-if="icon" :name="icon" :size="16" />
    <span><slot /></span>
  </button>
</template>
