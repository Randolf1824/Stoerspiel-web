<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { ref } from 'vue'
import { useModal } from './useModal'

const props = defineProps<{
  open: boolean
  /** accessible name */
  label: string
}>()
const emit = defineEmits<{ close: [] }>()
defineSlots<{ default(props: { close: (then?: () => void) => void }): unknown }>()

const SWIPE_CLOSE_PX = 80
const drag = ref(0)
let start: number | null = null
let closing = false

/** Moves the sheet out, runs the step and tells the parent (which then sets open to false). */
async function close(then?: () => void) {
  if (closing) return
  closing = true
  const left = hide()
  // Without the offset of a swipe, so that it moves on from where the finger left it.
  drag.value = 0
  const gone = await left
  closing = false
  if (!gone) return
  then?.()
  emit('close')
}

const { rendered, visible, hide, show } = useModal(() => props.open, 200, () => void close())

/** The browser closed it on its own (a second Escape). */
function closed() {
  if (props.open && !closing && visible.value) void show().then(() => close())
}

function dragStart(y: number, scrollTop: number) {
  start = scrollTop <= 0 ? y : null
}
function dragMove(y: number, event: Event) {
  if (start === null) return
  drag.value = Math.max(0, y - start)
  if (drag.value > 0 && event.cancelable) event.preventDefault()
}
function dragEnd() {
  start = null
  if (drag.value > SWIPE_CLOSE_PX) void close()
  else drag.value = 0
}
function handleDown(event: PointerEvent) {
  // Only a real pointer can be captured.
  if (event.pointerType) (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  dragStart(event.clientY, 0)
}
</script>

<template>
  <Teleport to="body">
    <dialog
      v-if="rendered"
      ref="dialog"
      tabindex="-1"
      :aria-label="label"
      aria-modal="true"
      class="fixed inset-0 m-0 flex h-dvh max-h-none w-screen max-w-none items-end justify-center overflow-hidden
        bg-transparent p-0 desk:items-center desk:p-6 text-ink backdrop:bg-transparent"
      @cancel.prevent="close()"
      @close="closed"
      @keydown.esc.stop.prevent="close()"
    >
      <div
        data-scrim
        class="absolute inset-0 bg-scrim transition-opacity ease-linear"
        :class="visible ? 'opacity-100 duration-[280ms]' : 'opacity-0 duration-200'"
        @click="close()"
      />
      <div
        class="relative flex max-h-[92dvh] w-full max-w-160 flex-col rounded-t-md border-t border-overlay-edge
          bg-overlay desk:max-w-140 desk:rounded-md desk:border desk:pt-6 desk:transition-[translate,opacity]"
        :class="[
          visible
            ? 'translate-y-0 ease-emphasized-decelerate'
            : 'translate-y-full ease-emphasized-accelerate desk:translate-y-4 desk:opacity-0',
          drag === 0 && 'transition-[translate]',
          visible ? 'duration-[280ms]' : 'duration-200',
        ]"
        :style="drag > 0 ? { translate: `0 ${drag}px` } : undefined"
      >
        <div
          class="flex shrink-0 cursor-grab touch-none justify-center pt-2 pb-4.5 desk:hidden"
          aria-hidden="true"
          @pointerdown="handleDown"
          @pointermove="dragMove($event.clientY, $event)"
          @pointerup="dragEnd"
          @pointercancel="dragEnd"
        >
          <div class="h-1 w-9 rounded-full bg-handle" />
        </div>
        <div
          class="min-h-0 overflow-y-auto overscroll-contain px-6 pb-[calc(30px+env(safe-area-inset-bottom))]"
          @touchstart="dragStart($event.touches[0]?.clientY ?? 0, ($event.currentTarget as HTMLElement).scrollTop)"
          @touchmove="dragMove($event.touches[0]?.clientY ?? 0, $event)"
          @touchend="dragEnd"
          @touchcancel="dragEnd"
        >
          <slot :close="close" />
        </div>
      </div>
    </dialog>
  </Teleport>
</template>
