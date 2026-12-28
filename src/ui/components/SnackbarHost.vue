<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { haptic } from '../haptics'
import { dismissSnackbar, pauseSnackbar, resumeSnackbar, snackbar } from '../snackbar'
import Snackbar from './Snackbar.vue'

/** distance from the lower edge, to stay above the navigation or a bottom bar */
withDefaults(defineProps<{ offset?: number }>(), { offset: 80 })

function act() {
  haptic('confirm')
  const action = snackbar.current?.onAction
  dismissSnackbar()
  action?.()
}
</script>

<template>
  <div
    role="status"
    aria-live="polite"
    class="pointer-events-none fixed inset-x-0 z-40 flex justify-center p-4"
    :style="{ bottom: `calc(${offset}px + env(safe-area-inset-bottom))` }"
  >
    <Transition
      appear
      enter-active-class="transition-[opacity,translate] duration-200 ease-standard"
      enter-from-class="translate-y-4 opacity-0"
      leave-active-class="transition-[opacity,translate] duration-150 ease-standard-accelerate"
      leave-to-class="translate-y-4 opacity-0"
    >
      <Snackbar
        v-if="snackbar.current && snackbar.visible"
        :key="snackbar.current.id"
        class="pointer-events-auto"
        :text="snackbar.current.text"
        :action-label="snackbar.current.actionLabel"
        :error="snackbar.current.error"
        @action="act"
        @pointerenter="pauseSnackbar"
        @pointerleave="resumeSnackbar"
        @focusin="pauseSnackbar"
        @focusout="resumeSnackbar"
      />
    </Transition>
  </div>
</template>
