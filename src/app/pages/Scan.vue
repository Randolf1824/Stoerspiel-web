<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Scanning the codes of a plan or an exercise with the camera (SPEC 6.6, 11.4). No picture is kept or sent.
import jsQR from 'jsqr'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { t } from '../../i18n'
import BackButton from '../../ui/components/BackButton.vue'
import Notice from '../../ui/components/Notice.vue'
import PrimaryButton from '../../ui/components/PrimaryButton.vue'
import SheetTextButton from '../../ui/components/SheetTextButton.vue'
import { useApp } from '../app'
import { usePage } from '../navigation/page'
import { cameraFailure, initialScan, scan, type CameraAccess, type ScanNotice } from './share/scanState'

// Time between two looks, and the largest square that is read; full codes are dense.
const LOOK_MILLIS = 120
const MAX_PIXELS = 1000
const RESTORE_MILLIS = 20

const page = usePage()
const app = useApp()
const ownPath = window.location.pathname

const supported = !!navigator.mediaDevices?.getUserMedia
const access = ref<CameraAccess>(supported ? 'checking' : 'none')
const state = shallowRef(initialScan())
const video = ref<HTMLVideoElement>()
const fileInput = ref<HTMLInputElement>()
const stream = shallowRef<MediaStream | null>(null)
const hidden = ref(document.visibilityState === 'hidden')

const NOTICES: Record<ScanNotice, string> = {
  notACode: 'scan_not_a_code',
  broken: 'scan_broken',
  otherSet: 'scan_other_plan',
}

const total = computed(() => state.value.collector.total)
const found = computed(() => state.value.collector.parts.size)

/** Something was handed to the import; its preview lies over this page. */
const handed = ref(false)

/** The camera only runs while this page is what the user sees. */
const watching = computed(() => access.value === 'granted' && !handed.value && !hidden.value && page.isTop.value &&
  app.imports.view.value === null)

let timer: ReturnType<typeof setTimeout> | undefined
let generation = 0
let gone = false
const canvas = document.createElement('canvas')

function stop() {
  generation++
  clearTimeout(timer)
  stream.value?.getTracks().forEach((track) => track.stop())
  stream.value = null
}

async function start() {
  stop()
  const mine = generation
  let next: MediaStream
  try {
    next = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    })
  } catch (error) {
    if (mine === generation) access.value = cameraFailure((error as DOMException).name)
    return
  }
  // Left or stopped while the browser was asking.
  if (mine !== generation || gone) {
    next.getTracks().forEach((track) => track.stop())
    return
  }
  stream.value = next
  // Unplugged, or the permission was taken back.
  next.getTracks().forEach((track) => track.addEventListener('ended', () => (access.value = 'none')))
  look(mine)
}

function look(mine: number) {
  timer = setTimeout(() => {
    if (mine !== generation) return
    read()
    if (mine === generation && !state.value.done) look(mine)
  }, LOOK_MILLIS)
}

/** Reads the square in the middle of the picture, which is what the frame shows. */
function read() {
  const source = video.value
  if (!source || !source.videoWidth) return
  const side = Math.min(source.videoWidth, source.videoHeight)
  const size = Math.min(side, MAX_PIXELS)
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return
  const left = (source.videoWidth - side) / 2
  const top = (source.videoHeight - side) / 2
  context.drawImage(source, left, top, side, side, 0, 0, size, size)
  const code = jsQR(context.getImageData(0, 0, size, size).data, size, size, { inversionAttempts: 'dontInvert' })
  if (code?.data) onCode(code.data)
}

function onCode(text: string) {
  const step = scan(state.value, text)
  state.value = step.state
  if (!step.result) return
  handed.value = true
  app.imports.offer({ type: 'qr', parts: step.state.collector.total }, step.result)
}

// The page stays under the preview until that is closed: "Back" of the browser then has an entry to take.
// If "Back" closed the preview, the router first puts the address of this page back; closing before that would go
// back too far.
let closing: ReturnType<typeof setTimeout> | undefined
function closeWhenRestored() {
  if (window.location.pathname === ownPath) page.close()
  else closing = setTimeout(closeWhenRestored, RESTORE_MILLIS)
}
watch(() => app.imports.view.value === null, (closed) => {
  if (closed && handed.value) closeWhenRestored()
})

function restart() {
  state.value = initialScan()
}

function openFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  handed.value = true
  void app.imports.offerFile(file)
}

watch(watching, (on) => {
  if (on) void start()
  else stop()
})
watch([video, stream], ([element, source]) => {
  if (!element || element.srcObject === source) return
  element.srcObject = source
  if (source) void element.play()?.catch(() => undefined)
})

const visibility = () => (hidden.value = document.visibilityState === 'hidden')

onMounted(async () => {
  document.addEventListener('visibilitychange', visibility)
  if (!supported) return
  let granted = false
  try {
    granted = (await navigator.permissions.query({ name: 'camera' as PermissionName })).state === 'granted'
  } catch {
    // Not every browser knows this permission by name; then the page asks first.
  }
  if (access.value === 'checking' && !gone) access.value = granted ? 'granted' : 'ask'
})

onBeforeUnmount(() => {
  gone = true
  clearTimeout(closing)
  document.removeEventListener('visibilitychange', visibility)
  stop()
})

/** From "Allow camera" or "Try again": asking the browser is what shows its own question. */
function allow() {
  if (access.value === 'granted') void start()
  else access.value = 'granted'
}
</script>

<template>
  <div class="flex h-full flex-col pt-4">
    <div class="pl-3"><BackButton :text="t('scan_cancel')" @click="page.close()" /></div>
    <div class="min-h-0 flex-1 overflow-y-auto px-6">
      <div class="mx-auto flex w-full max-w-140 flex-col items-center pb-6 short:max-w-200">
        <!-- A phone held across: the camera beside progress and messages, so that both are in view. -->
        <div
          v-if="access === 'granted'"
          class="flex w-full flex-col items-center short:grid short:grid-cols-2 short:content-start short:gap-x-6"
        >
          <div class="order-2 mt-0 aspect-square w-full max-w-[max(240px,calc(100dvh_-_200px))] overflow-hidden
            rounded-md border-2 border-ink p-0.5 short:col-start-1 short:row-span-6 short:row-start-1
            short:max-w-[calc(100dvh_-_88px)] short:justify-self-center">
            <video ref="video" class="size-full object-cover" muted autoplay playsinline />
          </div>
          <h1 class="order-1 my-4 text-center text-section short:col-start-2 short:mt-0">{{ t('scan_title') }}</h1>
          <div v-if="total > 1" class="order-3 flex w-full flex-col items-center short:col-start-2">
            <h2 class="mt-5 text-center text-title short:mt-0" aria-live="polite">
              {{ t('scan_parts', found, total) }}
            </h2>
            <p class="text-body-small text-mute">{{ t('scan_any_order') }}</p>
            <div class="mt-3 flex w-full gap-2" aria-hidden="true">
              <div
                v-for="part in total"
                :key="part"
                class="h-1.5 flex-1"
                :class="state.collector.parts.has(part) ? 'bg-accent' : 'bg-rule'"
              />
            </div>
          </div>
          <p class="order-4 my-4 text-center text-body-small text-mute short:col-start-2">{{ t('scan_hint') }}</p>
          <div class="order-5 short:col-start-2" aria-live="polite">
            <Notice v-if="state.notice">{{ t(NOTICES[state.notice]) }}</Notice>
            <SheetTextButton v-if="state.notice === 'otherSet'" @click="restart">
              {{ t('scan_restart') }}
            </SheetTextButton>
          </div>
        </div>
        <template v-else-if="access === 'ask' || access === 'denied'">
          <h1 class="mt-12 mb-3 text-center text-title">{{ t('camera_title') }}</h1>
          <p class="mb-5 text-center text-body">{{ t('camera_text') }}</p>
          <Notice v-if="access === 'denied'">{{ t('web_camera_denied') }}</Notice>
          <div class="mt-5 mb-3 flex w-full flex-col">
            <PrimaryButton @click="allow">
              {{ t(access === 'denied' ? 'web_camera_retry' : 'camera_allow') }}
            </PrimaryButton>
          </div>
          <SheetTextButton @click="fileInput?.click()">{{ t('import_open_file') }}</SheetTextButton>
        </template>

        <template v-else-if="access === 'none'">
          <Notice>{{ t('camera_none') }}</Notice>
          <div class="mt-5 flex w-full flex-col">
            <PrimaryButton @click="fileInput?.click()">{{ t('import_open_file') }}</PrimaryButton>
          </div>
        </template>

        <input ref="fileInput" type="file" accept=".json,application/json" class="hidden" @change="openFile">
      </div>
    </div>
  </div>
</template>
