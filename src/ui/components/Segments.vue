<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts" generic="T extends string | number">
import { computed } from 'vue'
import { haptic } from '../haptics'
import { vPress } from '../press'
import { rovingKey } from './roving'

const props = defineProps<{ options: { value: T; label: string }[]; modelValue: T; label: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: T] }>()

const current = computed(() => Math.max(0, props.options.findIndex((o) => o.value === props.modelValue)))

function select(index: number | null) {
  const option = index === null ? undefined : props.options[index]
  if (!option) return
  haptic('tick')
  emit('update:modelValue', option.value)
}
</script>

<template>
  <div role="radiogroup" :aria-label="label" class="flex gap-2">
    <button
      v-for="(option, index) in options"
      :key="option.value"
      v-press
      type="button"
      role="radio"
      :aria-checked="option.value === modelValue"
      :tabindex="index === current ? 0 : -1"
      class="min-h-12 min-w-min flex-1 basis-0 rounded-md border px-1.5 py-2 text-center text-body-small
        transition-colors duration-150 ease-standard"
      :class="option.value === modelValue ? 'border-button-bg bg-button-bg text-button-fg' : 'border-rule text-ink'"
      @click="select(index)"
      @keydown="select(rovingKey($event, index, options.length))"
    >
      {{ option.label }}
    </button>
  </div>
</template>
