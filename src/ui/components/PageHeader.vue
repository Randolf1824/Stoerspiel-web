<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import BackButton from './BackButton.vue'

withDefaults(defineProps<{ title: string; back?: boolean }>(), { back: true })
const emit = defineEmits<{ back: [] }>()
</script>

<template>
  <!-- Where a word would not fit beside "Back", the button gets a line of its own above the heading. -->
  <header class="flex flex-wrap-reverse items-center gap-x-2 pt-6 pr-4 pl-6 desk:pt-8 desk:pr-[calc(var(--column)-8px)] desk:pl-(--column)">
    <h1 class="min-w-min flex-1 text-[length:min(var(--text-title),10.5vw)] leading-[1.15]
      font-[640] tracking-[-0.01em] wide:text-title">{{ title }}</h1>
    <slot name="action">
      <div v-if="back" class="ml-auto"><BackButton @click="emit('back')" /></div>
    </slot>
  </header>
</template>
