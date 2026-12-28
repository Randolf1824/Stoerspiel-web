<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The diagram builder (SPEC 6.3) as a full-screen layer: tools, the table and "Done". "Back" takes the drawing over
// like "Done"; without a change it emits `cancel`, so that the exercise stays as it was.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, useTemplateRef } from 'vue'
import {
  addArrow, canRedo, canUndo, deleteItem, diagramEdit, editResult, move, placeAt, redo, select, undo,
  withLooseStrokes, withNumbers, withSnap, withTool, type DiagramEdit, type Tool,
} from '../../core/diagram/edit'
import type { Diagram } from '../../core/model'
import { t } from '../../i18n'
import OutlineButton from '../components/OutlineButton.vue'
import PageHeader from '../components/PageHeader.vue'
import PrimaryButton from '../components/PrimaryButton.vue'
import DiagramView from '../diagram/DiagramView.vue'
import LegendSheet from '../diagram/LegendSheet.vue'
import { useElementSize } from '../diagram/useElementSize'
import { useReducedMotion } from '../diagram/useReducedMotion'
import { builderBounds, viewport } from '../diagram/viewport'
import { haptic } from '../haptics'
import Icon from '../icons/Icon.vue'
import type { IconName } from '../icons/icons'
import { registerOverlay } from '../overlays'
import { vPress } from '../press'
import { accessibleItems, type AccessibleItem } from './accessibleItems'
import ArrowSheet from './ArrowSheet.vue'
import { createGestures } from './gesture'
import StrokeSheet from './StrokeSheet.vue'

const props = defineProps<{ diagram: Diagram; title?: string }>()
const emit = defineEmits<{
  /** undefined: nothing is drawn any more */
  done: [diagram: Diagram | undefined]
  cancel: []
}>()

const TOOLS: { tool: Tool; icon: IconName; label: string; hint: string }[] = [
  { tool: 'select', icon: 'select', label: 'builder_select', hint: 'builder_hint_select' },
  { tool: 'arrow', icon: 'arrow_tool', label: 'builder_arrow', hint: 'builder_hint_arrow' },
  { tool: 'stroke', icon: 'stroke_tool', label: 'builder_stroke', hint: 'builder_hint_stroke' },
  { tool: 'delete', icon: 'bin', label: 'builder_delete', hint: 'builder_hint_delete' },
]
// Where something added without a gesture appears; "Position" moves it from there.
const NEW_ARROW_FROM = { x: 0, y: -100 }
const NEW_ARROW_TO = { x: 0, y: 80 }
const NEW_STROKE = { x: 0, y: -100 }
const ARROW_KEYS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -5, y: 0 }, ArrowRight: { x: 5, y: 0 }, ArrowUp: { x: 0, y: 5 }, ArrowDown: { x: 0, y: -5 },
}

const opened = withLooseStrokes(toRaw(props.diagram))
// Fixed while the page is open, so that the table does not jump when something is drawn beside it.
const view = builderBounds(opened)
// Shallow: the logic compares values by identity.
const edit = shallowRef(diagramEdit(opened))
const preview = shallowRef<Diagram | null>(null)
const legend = ref(false)

const leaving = ref(false)
const change = (next: DiagramEdit) => {
  if (!leaving.value) edit.value = next
}
const reduced = useReducedMotion()

const canvas = useTemplateRef<HTMLElement>('canvas')
const size = useElementSize(canvas)
const shownViewport = computed(() => viewport(size.value, view))
const items = computed(() => accessibleItems(edit.value.diagram))
const hint = computed(() => TOOLS.find((entry) => entry.tool === edit.value.tool)!.hint)
const busy = computed(
  () => preview.value !== null || edit.value.selected !== null || edit.value.placing !== null || legend.value,
)

// Walking through the structure: the same words for the same values; a missing key and undefined are the same.
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  const x = a as Record<string, unknown>
  const y = b as Record<string, unknown>
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((key) => same(x[key], y[key]))
}

/** As long as the layer takes to slide out. */
const SLIDE_MILLIS = 250
let leaveTimer: ReturnType<typeof setTimeout> | undefined
// The overlay stays until the drawing is handed over: a second "Back" must not reach the editor before.
function finish() {
  if (leaving.value) return
  leaving.value = true
  gestures.dispose()
  preview.value = null
  leaveTimer = setTimeout(() => {
    unregister()
    if (same(edit.value.diagram, opened)) emit('cancel')
    else emit('done', editResult(edit.value))
  }, reduced.value ? 0 : SLIDE_MILLIS)
}
const unregister = registerOverlay(finish)

const gestures = createGestures({
  edit: () => edit.value,
  change,
  preview: (diagram) => (preview.value = diagram),
  viewport: () => viewport(canvas.value!.getBoundingClientRect(), view),
})
onBeforeUnmount(() => {
  clearTimeout(leaveTimer)
  unregister()
  gestures.dispose()
})

// A modal <dialog>: the focus stays on this layer and the editor behind it cannot be reached.
const layer = useTemplateRef<HTMLDialogElement>('layer')
let opener: HTMLElement | null = null
onMounted(async () => {
  opener = document.activeElement as HTMLElement | null
  // The teleported content is in the document only now.
  await nextTick()
  const element = layer.value
  if (!element?.isConnected) return
  if (typeof element.showModal === 'function') element.showModal()
  else element.setAttribute('open', '')
  canvas.value?.focus({ preventScroll: true })
})
onBeforeUnmount(() => {
  // While the modal dialog is open nothing outside of it takes the focus.
  layer.value?.close?.()
  if (opener?.isConnected) opener.focus()
})

function press(event: PointerEvent) {
  const box = canvas.value!.getBoundingClientRect()
  return { pointerId: event.pointerId, x: event.clientX - box.left, y: event.clientY - box.top }
}
function pointerDown(event: PointerEvent) {
  const box = canvas.value!.getBoundingClientRect()
  if (event.button !== 0 || box.width === 0 || box.height === 0) return
  // So that the release is heard of also outside the table.
  canvas.value!.setPointerCapture?.(event.pointerId)
  gestures.down(press(event))
}

function spot(entry: AccessibleItem) {
  const at = shownViewport.value.toScreen(entry.at)
  return { left: `${at.x}px`, top: `${at.y}px` }
}
function open(entry: AccessibleItem) {
  // A marker from a file has nothing to set.
  if (entry.item.type !== 'marker') change(select(edit.value, entry.item))
}
function remove(entry: AccessibleItem) {
  change(deleteItem(edit.value, entry.item))
  canvas.value?.focus()
}
function itemKey(event: KeyboardEvent, entry: AccessibleItem) {
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault()
    remove(entry)
    return
  }
  const by = ARROW_KEYS[event.key]
  if (!by) return
  event.preventDefault()
  change(move(edit.value, entry.item, 'whole', by, shownViewport.value.visible))
}

function keyDown(event: KeyboardEvent) {
  if (leaving.value) return
  const key = event.key.toLowerCase()
  if (key === 'escape') {
    event.preventDefault()
    finish()
  } else if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')) {
    event.preventDefault()
    change(key === 'y' || event.shiftKey ? redo(edit.value) : undo(edit.value))
  }
}

function toggle(next: DiagramEdit) {
  haptic('toggle')
  change(next)
}
const placedKey = computed(() => (edit.value.placing ? `${edit.value.placing.x} ${edit.value.placing.y}` : ''))
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="layer"
      :aria-label="title ?? t('builder_title')"
      data-builder
      class="builder fixed inset-0 m-0 flex h-dvh max-h-none w-screen max-w-none flex-col border-0 bg-bg p-0
        pt-[env(safe-area-inset-top)] text-ink backdrop:bg-transparent"
      :class="leaving && 'builder-leaving'"
      @keydown="keyDown"
      @cancel.prevent="finish"
    >
      <div class="builder-controls">
        <PageHeader :title="title ?? t('builder_title')" @back="finish" />
        <div role="toolbar" :aria-label="title ?? t('builder_title')" class="flex justify-between px-6 pt-2">
          <button
            v-for="entry in TOOLS"
            :key="entry.tool"
            v-press
            type="button"
            :aria-label="t(entry.label)"
            :title="t(entry.label)"
            :aria-pressed="edit.tool === entry.tool"
            class="inline-flex size-12 items-center justify-center rounded-md border"
            :class="edit.tool === entry.tool ? 'border-button-bg bg-button-bg text-button-fg' : 'border-rule'"
            @click="change(withTool(edit, entry.tool))"
          >
            <Icon :name="entry.icon" :size="22" />
          </button>
          <button
            v-for="step in ['undo', 'redo'] as const"
            :key="step"
            v-press
            type="button"
            :aria-label="t(`builder_${step}`)"
            :title="t(`builder_${step}`)"
            :disabled="step === 'undo' ? !canUndo(edit) : !canRedo(edit)"
            class="inline-flex size-12 items-center justify-center rounded-md border border-rule"
            @click="change(step === 'undo' ? undo(edit) : redo(edit))"
          >
            <Icon :name="step" :size="22" />
          </button>
        </div>
        <div class="flex gap-2 px-6 pt-2">
          <button
            v-for="option in [
              { label: 'builder_numbers', on: edit.numbered, next: () => withNumbers(edit, !edit.numbered) },
              { label: 'builder_grid_short', on: edit.snap, next: () => withSnap(edit, !edit.snap) },
            ]"
            :key="option.label"
            v-press
            type="button"
            role="switch"
            :aria-checked="option.on"
            :aria-label="t(option.label)"
            class="flex h-12 flex-1 basis-0 items-center justify-center gap-1.5 rounded-md text-body-small"
            :class="option.on ? 'border-[1.5px] border-ink' : 'border border-rule'"
            @click="toggle(option.next())"
          >
            <Icon v-if="option.on" name="check" :size="16" />{{ t(option.label) }}
          </button>
        </div>
        <!-- Two lines, so that the drawing does not move when the tool changes. -->
        <p class="min-h-[calc(2lh+16px)] px-6 py-2 text-body-small text-mute">{{ t(hint) }}</p>
      </div>
      <div class="builder-table relative min-h-0 flex-1 border-t border-rule">
        <div
          ref="canvas"
          data-canvas
          tabindex="-1"
          role="group"
          :aria-label="t('builder_table')"
          class="absolute inset-0 touch-none select-none"
          :class="edit.tool === 'arrow' || edit.tool === 'stroke' ? 'cursor-crosshair' : 'cursor-pointer'"
          @pointerdown="pointerDown"
          @pointermove="gestures.move(press($event))"
          @pointerup="gestures.up(press($event))"
          @pointercancel="gestures.cancel(press($event))"
          @touchend.prevent
          @contextmenu.prevent
        >
          <DiagramView
            class="size-full"
            :diagram="preview ?? edit.diagram"
            :view="view"
            :grips="edit.tool === 'select' || edit.tool === 'arrow'"
            :animated="!busy"
          />
        </div>
        <div class="pointer-events-none absolute inset-0 overflow-hidden">
          <template v-for="entry in items" :key="`${entry.item.type} ${entry.item.index}`">
            <button
              type="button"
              class="absolute size-12 -translate-1/2 rounded-md text-table-line focus-visible:ring-2
                focus-visible:ring-table-ink"
              :style="spot(entry)"
              :aria-label="entry.name"
              @click="open(entry)"
              @keydown="itemKey($event, entry)"
            />
            <button
              type="button"
              class="sr-only rounded-md border border-rule bg-bg text-body-small focus:not-sr-only
                focus:pointer-events-auto focus:absolute focus:right-2 focus:bottom-2 focus:min-h-12 focus:px-4"
              :aria-label="`${t('delete_confirm')}: ${entry.name}`"
              @click="remove(entry)"
            >
              {{ t('delete_confirm') }}
            </button>
          </template>
        </div>
        <button
          type="button"
          class="sr-only rounded-md border border-rule bg-bg text-body-small focus:not-sr-only focus:absolute
            focus:top-2 focus:left-2 focus:min-h-12 focus:px-4"
          @click="change(addArrow(edit, NEW_ARROW_FROM, NEW_ARROW_TO, shownViewport.visible))"
        >
          {{ t('builder_add_arrow') }}
        </button>
        <button
          type="button"
          class="sr-only rounded-md border border-rule bg-bg text-body-small focus:not-sr-only focus:absolute
            focus:top-2 focus:right-2 focus:min-h-12 focus:px-4"
          @click="change(placeAt(edit, NEW_STROKE, shownViewport.visible))"
        >
          {{ t('builder_add_stroke') }}
        </button>
      </div>
      <!-- "Legend" and the main action, at the lower edge like "Save" in the editors. -->
      <div class="builder-bar border-t border-rule bg-bg pb-[env(safe-area-inset-bottom)]">
        <div class="mx-auto flex w-full max-w-152 items-center gap-3 px-6 py-3">
          <OutlineButton class="min-h-14" icon="info" @click="legend = true">{{ t('legend_button') }}</OutlineButton>
          <PrimaryButton class="flex-1" @click="finish">{{ t('editor_done') }}</PrimaryButton>
        </div>
      </div>
      <ArrowSheet
        v-if="edit.selected?.type === 'arrow'"
        :key="edit.selected.index"
        :edit="edit"
        :index="edit.selected.index"
        :view="shownViewport.visible"
        @change="change"
      />
      <!-- A marker from a file can be moved and deleted, it has no settings. -->
      <StrokeSheet
        v-else-if="edit.selected?.type === 'stroke' || edit.placing"
        :key="edit.selected ? `at ${edit.selected.index}` : placedKey"
        :edit="edit"
        :index="edit.selected?.type === 'stroke' ? edit.selected.index : undefined"
        :view="shownViewport.visible"
        @change="change"
      />
      <LegendSheet :open="legend" @close="legend = false" />
    </dialog>
  </Teleport>
</template>

<style scoped>
/* Editors come in from the right (design-projekt.md). */
.builder {
  animation: builder-in 250ms var(--ease-page);
}

.builder-leaving {
  translate: 100% 0;
  pointer-events: none;
  transition: translate 250ms var(--ease-page);
}

@keyframes builder-in {
  from {
    translate: 100% 0;
  }
}

.builder-controls {
  width: 100%;
  max-width: 38rem;
  margin-inline: auto;
}

/* A phone held sideways, where the table would get no height below the controls, and the desktop (SPEC 11.5):
   the controls stand beside the table. */
@media (orientation: landscape) and (max-height: 599px), (min-width: 1200px) and (min-height: 480px) {
  .builder {
    display: grid;
    grid-template-columns: minmax(20rem, 28rem) 1fr;
    grid-template-rows: minmax(0, 1fr) auto;
  }

  .builder-controls {
    min-height: 0;
    overflow-y: auto;
  }

  .builder-table {
    grid-column: 2;
    grid-row: 1 / span 2;
    border-left-width: 1px;
  }

  .builder-bar {
    grid-column: 1;
    grid-row: 2;
  }
}
</style>
