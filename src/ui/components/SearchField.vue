<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import Icon from '../icons/Icon.vue'

defineProps<{ modelValue: string; hint: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>

<template>
  <label
    class="flex min-h-12 items-center gap-2.5 rounded-md border border-rule px-3.5 focus-within:border-ink
      focus-within:shadow-[inset_0_0_0_0.5px_currentColor]"
  >
    <Icon name="search" :size="20" class="text-mute" />
    <input
      type="search"
      :value="modelValue"
      :placeholder="hint"
      :aria-label="hint"
      class="min-w-0 flex-1 self-stretch bg-transparent text-body text-ink outline-none placeholder:text-mute"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    />
  </label>
</template>
