<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { useId } from 'vue'
import { haptic, type Haptic } from '../haptics'
import { vPress } from '../press'
import { useModal } from './useModal'

const props = defineProps<{
  open: boolean
  /** a question */
  title: string
  confirmText?: string
  cancelText?: string
  confirmDisabled?: boolean
  /** 'reject' where something is deleted */
  confirmHaptics?: Haptic
}>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()

const titleId = useId()
const { rendered, visible, show } = useModal(() => props.open, 150, () => emit('cancel'))

function confirm() {
  if (!props.open) return
  if (props.confirmHaptics) haptic(props.confirmHaptics)
  emit('confirm')
}
function cancel() {
  if (props.open) emit('cancel')
}
function closed() {
  if (props.open && visible.value) void show().then(cancel)
}
</script>

<template>
  <Teleport to="body">
    <dialog
      v-if="rendered"
      ref="dialog"
      tabindex="-1"
      :aria-labelledby="titleId"
      aria-modal="true"
      class="fixed inset-0 m-0 flex h-dvh max-h-none w-screen max-w-none items-center justify-center bg-transparent
        px-6 py-4 text-ink backdrop:bg-transparent"
      @cancel.prevent="cancel"
      @close="closed"
      @keydown.esc.stop.prevent="cancel"
    >
      <div
        data-scrim
        class="absolute inset-0 bg-scrim transition-opacity ease-linear"
        :class="visible ? 'opacity-100 duration-200' : 'opacity-0 duration-150'"
        @click="cancel"
      />
      <div
        class="relative flex max-h-full w-full max-w-140 flex-col rounded-md border border-overlay-edge bg-overlay p-6
          transition-[opacity,scale]"
        :class="
          visible
            ? 'scale-100 opacity-100 duration-200 ease-emphasized-decelerate'
            : 'opacity-0 duration-150 ease-standard-accelerate starting:scale-95'
        "
      >
        <h2 :id="titleId" class="text-section">{{ title }}</h2>
        <div v-if="$slots.default" class="mt-3 min-h-0 overflow-y-auto text-body-small text-mute">
          <slot />
        </div>
        <!-- Side by side and equally wide; below each other where a word would be broken apart. -->
        <div v-if="confirmText || cancelText" class="mt-6 flex flex-wrap gap-3">
          <button
            v-if="cancelText"
            v-press="{ scale: true }"
            type="button"
            class="min-h-12 min-w-min flex-1 basis-0 rounded-md border border-rule px-3 text-button"
            @click="cancel"
          >
            {{ cancelText }}
          </button>
          <button
            v-if="confirmText"
            v-press="{ scale: true }"
            type="button"
            :disabled="confirmDisabled"
            class="min-h-12 min-w-min flex-1 basis-0 rounded-md bg-button-bg px-3 text-button text-button-fg"
            @click="confirm"
          >
            {{ confirmText }}
          </button>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>
