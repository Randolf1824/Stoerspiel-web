<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The drawing of the training; a tap opens the legend.
import { computed } from 'vue'
import type { Diagram } from '../../../core/model'
import { t } from '../../../i18n'
import DiagramView from '../../../ui/diagram/DiagramView.vue'
import Fade from './Fade.vue'

/** `json` and not the object: the view of the training is new ten times a second, and the ball must not start anew. */
const props = defineProps<{ json: string; paused: boolean }>()
const emit = defineEmits<{ legend: [] }>()
const diagram = computed(() => JSON.parse(props.json) as Diagram)
</script>

<template>
  <button type="button" data-run-diagram class="block rounded-md" :title="t('legend_title')" @click="emit('legend')">
    <Fade :state="json" class="size-full">
      <DiagramView :diagram="diagram" class="size-full" :animated="!paused" />
    </Fade>
  </button>
</template>
