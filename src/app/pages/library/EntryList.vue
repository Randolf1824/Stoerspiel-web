<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The entries of a plan (SPEC 6.4; EntryList.kt of the app, component "Ziehen" of the design system). An entry is
// moved by its handle, by holding it, or with the arrow keys on the handle; a tap opens its sheet.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { t } from '../../../i18n'
import Notice from '../../../ui/components/Notice.vue'
import { haptic } from '../../../ui/haptics'
import Icon from '../../../ui/icons/Icon.vue'
import { vPress } from '../../../ui/press'
import { dragGap, dragShift, dragTarget, scrollStep } from './dragOrder'
import type { EntryRow } from './entries'
import SmallButton from './SmallButton.vue'

const props = defineProps<{
  rows: EntryRow[]
  /** what scrolls the page */
  scroller: HTMLElement | null
  large: boolean
}>()
const emit = defineEmits<{ open: [index: number]; remove: [index: number]; move: [from: number, to: number] }>()

const LIFT = 10
const HOLD_MILLIS = 500
const HOLD_SLOP = 8
const DRAG_SLOP = 3
const SETTLE_MILLIS = 200

const list = useTemplateRef<HTMLElement>('list')
const from = ref<number | null>(null)
const distance = ref(0)
const settling = ref(false)
let heights: number[] = []

const target = computed(() => (from.value === null ? 0 : dragTarget(heights, from.value, distance.value)))
const gap = computed(() => (from.value === null ? 0 : dragGap(heights, from.value, target.value)))

/** The pointer that is down, before and while it drags. */
interface Press {
  id: number
  index: number
  x: number
  y: number
  pointer: number
  scroll: number
  byHandle: boolean
  hold?: ReturnType<typeof setTimeout>
}
let press: Press | null = null
let frame = 0
let settleTimer: ReturnType<typeof setTimeout> | undefined
// The click that follows a drop must not open the entry.
let swallowClick = false

const items = () => [...(list.value?.querySelectorAll<HTMLElement>(':scope > [data-entry]') ?? [])]

function down(event: PointerEvent, index: number, byHandle: boolean) {
  if (event.button !== 0 || press || from.value !== null) return
  swallowClick = false
  press = {
    id: event.pointerId, index, byHandle, x: event.clientX, y: event.clientY, pointer: event.clientY,
    scroll: props.scroller?.scrollTop ?? 0,
  }
  if (!byHandle) press.hold = setTimeout(start, HOLD_MILLIS)
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', cancel)
}

function start() {
  if (!press || from.value !== null) return
  heights = items().map((item) => item.offsetHeight)
  haptic('long')
  distance.value = 0
  from.value = press.index
  props.scroller?.addEventListener('wheel', block, { passive: false })
  window.addEventListener('keydown', escape, true)
  frame = requestAnimationFrame(follow)
}

function block(event: Event) {
  event.preventDefault()
}

function update() {
  if (!press || from.value === null) return
  const before = target.value
  distance.value = press.pointer - press.y + (props.scroller?.scrollTop ?? 0) - press.scroll
  if (target.value !== before) haptic('tick')
}

/** While a row is held near an edge, the page follows until the end of the list is in view. */
function follow() {
  if (!press || from.value === null) return
  const area = props.scroller?.getBoundingClientRect()
  const span = list.value?.getBoundingClientRect()
  if (area && span && props.scroller) {
    const step = scrollStep(area, span, press.pointer, press.y)
    if (step !== 0) {
      props.scroller.scrollTop += step
      update()
    }
  }
  frame = requestAnimationFrame(follow)
}

function move(event: PointerEvent) {
  if (!press || event.pointerId !== press.id) return
  press.pointer = event.clientY
  if (from.value !== null) return update()
  const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y)
  if (press.byHandle) {
    if (moved > DRAG_SLOP) {
      start()
      update()
    }
  } else if (moved > HOLD_SLOP) {
    // A swipe that scrolls, not a hold.
    release()
  }
}

function release() {
  if (!press) return
  clearTimeout(press.hold)
  press = null
  cancelAnimationFrame(frame)
  props.scroller?.removeEventListener('wheel', block)
  window.removeEventListener('keydown', escape, true)
  window.removeEventListener('pointermove', move)
  window.removeEventListener('pointerup', up)
  window.removeEventListener('pointercancel', cancel)
}

function up(event: PointerEvent) {
  if (!press || event.pointerId !== press.id) return
  const { byHandle } = press
  release()
  if (from.value === null) return
  // A click follows only where the press began on the row itself.
  if (!byHandle) {
    swallowClick = true
    setTimeout(() => (swallowClick = false), 50)
  }
  settle(target.value)
}

function cancel(event: PointerEvent) {
  if (!press || event.pointerId !== press.id) return
  release()
  if (from.value !== null) settle(from.value)
}

function escape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || from.value === null) return
  event.preventDefault()
  event.stopPropagation()
  release()
  settle(from.value)
}

/** Lets the dragged row glide into the gap, and only then takes over the new order. */
function settle(to: number) {
  const start = from.value
  if (start === null) return
  distance.value = dragGap(heights, start, to)
  settling.value = true
  settleTimer = setTimeout(() => {
    from.value = null
    distance.value = 0
    settling.value = false
    if (to !== start) emit('move', start, to)
  }, SETTLE_MILLIS)
}

function style(index: number) {
  const start = from.value
  if (start === null) return undefined
  if (index === start) return { translate: `0 ${distance.value - (settling.value ? 0 : LIFT)}px` }
  return { translate: `0 ${dragShift(heights, start, target.value, index)}px` }
}

function open(index: number) {
  if (swallowClick) swallowClick = false
  else if (from.value === null) emit('open', index)
}

// ---- keyboard ----
const announcement = ref('')

async function keyMove(event: KeyboardEvent, index: number) {
  const by = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
  if (by === 0) return
  event.preventDefault()
  const to = index + by
  if (from.value !== null || to < 0 || to >= props.rows.length) return
  const name = props.rows[index]!.title
  emit('move', index, to)
  announcement.value = t('web_entry_moved', name, to + 1)
  await nextTick()
  items()[to]?.querySelector<HTMLElement>('[data-handle]')?.focus()
}

// The page must not be scrolled by a touch while a row is held. Registered from the start: a browser does not ask a
// listener that appears during the gesture.
function touchMove(event: TouchEvent) {
  if (from.value !== null && event.cancelable) event.preventDefault()
}
onMounted(() => list.value?.addEventListener('touchmove', touchMove, { passive: false }))
onBeforeUnmount(() => {
  release()
  clearTimeout(settleTimer)
  list.value?.removeEventListener('touchmove', touchMove)
})
// The rows change under the finger, for example by another tab: the drag is over.
watch(() => props.rows.length, () => {
  release()
  from.value = null
  settling.value = false
})

function meta(row: EntryRow) {
  const players = t(row.switch ? 'plan_entry_switch' : 'plan_entry_single')
  return row.pause === undefined ? players : `${players} · ${t('plan_entry_pause', row.pause)}`
}
</script>

<template>
  <!-- While dragging, the list lies above what follows it on the page, so that the dragged row does too. -->
  <div ref="list" class="relative" :class="from !== null && 'z-10 select-none'" @contextmenu.prevent>
    <div
      v-for="(row, index) in rows"
      :key="index"
      class="relative"
      :class="[
        from === index && 'z-10',
        from !== null && (from !== index || settling) && 'transition-[translate] duration-200 ease-standard',
      ]"
      :style="style(index)"
      data-entry
    >
      <div
        class="flex select-none"
        :class="[
          large ? 'flex-col' : 'items-center gap-3',
          from === index
            ? 'rounded-md border-[1.5px] border-ink bg-overlay px-2'
            : index < rows.length - 1 && 'border-b border-rule',
        ]"
      >
        <button
          v-press="{ kind: 'row' }"
          type="button"
          class="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 text-left [-webkit-touch-callout:none]"
          data-open
          @pointerdown="down($event, index, false)"
          @click="open(index)"
        >
          <span class="w-5.5 shrink-0 text-index text-accent">{{ index + 1 }}</span>
          <span class="flex min-w-0 flex-1 flex-col gap-0.5">
            <span class="text-body wrap-break-word">{{ row.title }}</span>
            <Notice v-if="row.missing">{{ t('plan_entry_missing') }}</Notice>
            <span v-else class="text-meta text-mute">{{ meta(row) }}</span>
            <span v-if="large" class="text-body">{{ row.duration ?? '–' }}</span>
          </span>
          <span v-if="!large" class="text-body">{{ row.duration ?? '–' }}</span>
        </button>
        <div class="flex shrink-0 justify-end">
          <SmallButton
            icon="bin"
            :label="t('entry_delete', row.title)"
            :disabled="from !== null"
            data-delete
            @click="emit('remove', index)"
          />
          <button
            type="button"
            class="inline-flex size-12 cursor-grab touch-none items-center justify-center rounded-md text-mute"
            :aria-label="t('web_entry_handle', row.title)"
            :title="t('web_entry_handle', row.title)"
            data-handle
            @pointerdown="down($event, index, true)"
            @keydown="keyMove($event, index)"
          >
            <Icon name="grip" :size="22" />
          </button>
        </div>
      </div>
    </div>
    <!-- The place where the entry would be dropped. -->
    <div
      v-if="from !== null && !settling"
      aria-hidden="true"
      class="pointer-events-none absolute inset-x-0 rounded-md border border-dashed border-mute"
      :style="{ top: `${heights.slice(0, from).reduce((a, b) => a + b, 0) + gap}px`, height: `${heights[from]}px` }"
    />
    <p class="sr-only" aria-live="assertive">{{ announcement }}</p>
  </div>
</template>
