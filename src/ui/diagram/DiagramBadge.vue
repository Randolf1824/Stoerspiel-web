<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The box for hand and stroke, as wide as its words.
import { onMounted, ref, useTemplateRef, watch } from 'vue'

const props = defineProps<{ text: string; x: number; y: number }>()

/** Half a letter of Archivo at 10 units, where the text cannot be measured. */
const LETTER = 6.4
const element = useTemplateRef<SVGTextElement>('words')
const width = ref(props.text.length * LETTER)

function measure() {
  const measured = element.value?.getComputedTextLength?.()
  width.value = measured || props.text.length * LETTER
}
onMounted(() => {
  measure()
  // The bundled font may arrive after the first drawing.
  void document.fonts?.ready.then(measure)
})
watch(() => props.text, measure, { flush: 'post' })
</script>

<template>
  <g>
    <rect :x="x - width / 2 - 4" :y="y - 6.5" :width="width + 8" height="13" class="fill-table-line" />
    <text
      ref="words"
      :x="x"
      :y="y"
      text-anchor="middle"
      dominant-baseline="central"
      font-size="10"
      font-weight="600"
      class="fill-table-ink"
    >{{ text }}</text>
  </g>
</template>
