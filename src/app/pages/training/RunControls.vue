<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Restart, pause and skip; in countdown and pause "skip" has a name of its own.
import { computed } from 'vue'
import type { RunView } from '../../../core/run/runState'
import { t } from '../../../i18n'
import IconButton from '../../../ui/components/IconButton.vue'
import PrimaryButton from '../../../ui/components/PrimaryButton.vue'
import { vPress } from '../../../ui/press'

const props = defineProps<{ view: RunView; wide: boolean }>()
const emit = defineEmits<{ pause: []; resume: []; skip: []; restart: [] }>()

const named = computed(() => {
  if (props.view.phase === 'countdown') return t('run_start_now')
  return props.view.phase === 'pause' ? t('run_end_pause') : null
})
</script>

<template>
  <div>
    <div class="flex items-center gap-3">
      <IconButton icon="restart" size="control" :label="t('run_restart')" @click="emit('restart')" />
      <PrimaryButton
        class="min-w-0 flex-1"
        size="control"
        :icon="view.paused ? 'play' : 'pause'"
        @click="view.paused ? emit('resume') : emit('pause')"
      >
        {{ t(view.paused ? 'run_resume' : 'run_pause') }}
      </PrimaryButton>
      <IconButton
        v-if="!named || wide"
        icon="skip"
        size="control"
        :label="named ?? t('run_skip')"
        @click="emit('skip')"
      />
    </div>
    <button
      v-if="named && !wide"
      v-press
      type="button"
      class="min-h-12 w-full rounded-md text-button"
      @click="emit('skip')"
    >
      {{ named }}
    </button>
  </div>
</template>
