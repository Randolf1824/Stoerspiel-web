<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { haptic } from '../haptics'
import { vPress } from '../press'
import AppSwitch from './AppSwitch.vue'

const props = defineProps<{ modelValue: boolean; label: string; meta?: string; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

function toggle() {
  haptic('toggle')
  emit('update:modelValue', !props.modelValue)
}
</script>

<template>
  <button
    v-press="{ kind: 'row' }"
    type="button"
    role="switch"
    :aria-checked="modelValue"
    :disabled="disabled"
    class="flex min-h-16 w-full items-center gap-3 border-t border-rule py-2 text-left"
    @click="toggle"
  >
    <span class="min-w-0 flex-1">
      <span class="block text-body">{{ label }}</span>
      <span v-if="meta" class="block text-body-small text-mute">{{ meta }}</span>
    </span>
    <AppSwitch :checked="modelValue" />
  </button>
</template>
