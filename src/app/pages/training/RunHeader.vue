<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Progress in the plan and "End".
import type { RunView } from '../../../core/run/runState'
import { t } from '../../../i18n'
import { vPress } from '../../../ui/press'

defineProps<{ view: RunView }>()
const emit = defineEmits<{ stop: [] }>()
</script>

<template>
  <div>
    <div class="flex items-center gap-2">
      <p class="min-w-0 flex-1 text-body-small text-mute">
        {{ t(view.phase === 'pause' ? 'run_after' : 'run_progress', view.number, view.count) }}
      </p>
      <button
        v-press
        type="button"
        class="min-h-12 min-w-12 rounded-md px-2 text-body-small text-mute underline"
        @click="emit('stop')"
      >
        {{ t('run_stop') }}
      </button>
    </div>
    <div class="flex gap-1" aria-hidden="true">
      <div
        v-for="(segment, index) in view.segments"
        :key="index"
        class="h-[3px] min-w-px bg-rule"
        :style="{ flex: `${Math.max(segment.weight, 1)} 1 0px` }"
      >
        <div class="h-full bg-accent" :style="{ width: `${segment.done * 100}%` }" />
      </div>
    </div>
  </div>
</template>
