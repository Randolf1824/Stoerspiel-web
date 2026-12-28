<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// A plan or an exercise as QR codes for another device (SPEC 6.6), or as a file.
import { computed, onScopeDispose, ref, watch } from 'vue'
import { emit } from '../../core/json/emitter'
import type { Bundle, Exercise } from '../../core/model'
import { maxBytes } from '../../core/security/safeImporter'
import { bundleOf } from '../../core/share/qr'
import { t, tn } from '../../i18n'
import BackButton from '../../ui/components/BackButton.vue'
import IconButton from '../../ui/components/IconButton.vue'
import SheetTextButton from '../../ui/components/SheetTextButton.vue'
import SwitchRow from '../../ui/components/SwitchRow.vue'
import { useApp } from '../app'
import { usePage } from '../navigation/page'
import { shareDocument } from '../sharing'
import { useWakeLock } from '../wakeLock'
import QrCode from './share/QrCode.vue'
import { useCodes } from './share/useCodes'

/** SPEC 6.6: how long one code is shown when they turn by themselves. */
const TURN_MILLIS = 1500

const props = defineProps<{ kind: 'plan' | 'exercise'; id: string }>()
const page = usePage()
const app = useApp()
// The brightness cannot be raised in a browser, but the screen stays on (SPEC 11.4).
useWakeLock(() => true)

const single = computed(() => props.kind === 'exercise')
const loading = computed(() => app.library.state.value.status === 'loading')

const shared = computed<Bundle | Exercise | null>(() => {
  const exercises = app.library.exercisesById.value
  if (single.value) return exercises.get(props.id) ?? null
  const plan = app.library.plans.value.find((candidate) => candidate.id === props.id)
  return plan ? bundleOf(plan, exercises) : null
})

const name = computed(() => {
  const document = shared.value
  if (!document) return ''
  return document.kind === 'bundle' ? document.plan.name : document.name
})

/** Within the limit at which it can be received again (SPEC 4.9). */
const asFile = computed(() => {
  const document = shared.value
  return document !== null && new TextEncoder().encode(emit(document, 'file')).length <= maxBytes(document.kind)
})

const codes = useCodes(() => shared.value)
const index = ref(0)
const auto = ref(true)
const count = computed(() => codes.value?.length ?? 0)
const current = computed(() => codes.value?.[index.value] ?? null)

function turn(step: number) {
  if (count.value > 0) index.value = (index.value + step + count.value) % count.value
}

watch(codes, () => (index.value = 0))

// Starts anew after turning by hand, so that the chosen code stays its full time.
let timer: ReturnType<typeof setTimeout> | undefined
watch([index, auto, codes], () => {
  clearTimeout(timer)
  if (auto.value && count.value > 1) timer = setTimeout(() => turn(1), TURN_MILLIS)
}, { immediate: true })
onScopeDispose(() => clearTimeout(timer))

const subtitle = computed(() => {
  const document = shared.value
  if (document?.kind !== 'bundle') return t('share_subtitle_exercise')
  return tn('share_subtitle', document.exercises.length)
})

function shareAsFile() {
  // Directly in the click: the share menu of the browser asks for that.
  if (shared.value) void shareDocument(shared.value)
}
</script>

<template>
  <div class="flex h-full flex-col pt-4">
    <div class="pl-3"><BackButton :text="t('share_close')" @click="page.close()" /></div>
    <div class="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
      <!-- A phone held across: the code beside its name and controls, so that all of it is in view. -->
      <div class="mx-auto flex w-full max-w-140 flex-col items-center short:grid short:max-w-200 short:grid-cols-2
        short:content-start short:gap-x-6">
        <h1 class="mt-3 max-w-full text-center text-title wrap-break-word short:col-start-2">{{ name }}</h1>
        <template v-if="!loading">
          <p v-if="!shared" class="py-5 text-center text-body">
            {{ t(single ? 'editor_missing' : 'plan_editor_missing') }}
          </p>
          <p v-else-if="!current" class="py-5 text-center text-body">
            {{ t(asFile ? 'share_too_large' : 'share_too_large_file') }}
          </p>
          <template v-else>
            <p class="mt-2 mb-5 text-center text-body-small text-mute short:col-start-2">{{ subtitle }}</p>
            <div class="w-full max-w-110 short:col-start-1 short:row-span-6 short:row-start-1
              short:max-w-[calc(100dvh_-_88px)] short:justify-self-center">
              <QrCode :code="current" :label="t('share_code', index + 1, count)" />
            </div>
            <template v-if="count > 1">
              <div class="flex items-center gap-5 py-4 short:col-start-2 short:justify-self-center">
                <IconButton icon="chevron_left" :label="t('share_previous')" @click="turn(-1)" />
                <p class="text-section">{{ index + 1 }} / {{ count }}</p>
                <IconButton icon="chevron_right" :label="t('share_next')" @click="turn(1)" />
              </div>
              <SwitchRow v-model="auto" class="short:col-start-2" :label="t('share_auto')" />
            </template>
          </template>
          <SheetTextButton v-if="asFile" class="short:col-start-2" @click="shareAsFile">
            {{ t('share_file') }}
          </SheetTextButton>
        </template>
      </div>
    </div>
  </div>
</template>
