<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts" generic="T extends string | number">
import { computed } from 'vue'
import { vPress } from '../press'
import { rovingKey } from './roving'

const props = defineProps<{
  tabs: { value: T; label: string }[]
  modelValue: T
  label: string
  /** ids are `{idPrefix}-tab-{value}`; the panels should be `{idPrefix}-panel-{value}` */
  idPrefix?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: T] }>()

const current = computed(() => Math.max(0, props.tabs.findIndex((o) => o.value === props.modelValue)))

function select(index: number | null) {
  const tab = index === null ? undefined : props.tabs[index]
  if (tab) emit('update:modelValue', tab.value)
}
</script>

<template>
  <div class="relative border-b border-rule">
    <div role="tablist" :aria-label="label" class="flex">
      <button
        v-for="(tab, index) in tabs"
        :id="idPrefix ? `${idPrefix}-tab-${tab.value}` : undefined"
        :key="tab.value"
        v-press="{ kind: 'inset' }"
        type="button"
        role="tab"
        :aria-selected="tab.value === modelValue"
        :aria-controls="idPrefix ? `${idPrefix}-panel-${tab.value}` : undefined"
        :tabindex="index === current ? 0 : -1"
        class="min-h-12 flex-1 basis-0 px-2 text-body transition-colors duration-150"
        :class="tab.value === modelValue ? 'font-semibold text-ink' : 'text-mute'"
        @click="select(index)"
        @keydown="select(rovingKey($event, index, tabs.length))"
      >
        {{ tab.label }}
      </button>
    </div>
    <div
      aria-hidden="true"
      class="absolute -bottom-px left-0 h-0.5 bg-ink transition-[translate] duration-250 ease-page"
      :style="{ width: `${100 / tabs.length}%`, translate: `${current * 100}% 0` }"
    />
  </div>
</template>
