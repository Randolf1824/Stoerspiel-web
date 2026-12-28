<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The form after a training (SPEC 6.7; ResultScreen.kt). While a result waits, the app shows nothing else.
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import type { HistoryForm, HistoryFormError } from '../../core/history/form'
import { locale, t } from '../../i18n'
import AppDialog from '../../ui/components/AppDialog.vue'
import BottomBar from '../../ui/components/BottomBar.vue'
import Notice from '../../ui/components/Notice.vue'
import PrimaryButton from '../../ui/components/PrimaryButton.vue'
import SheetTextButton from '../../ui/components/SheetTextButton.vue'
import Icon from '../../ui/icons/Icon.vue'
import { haptic } from '../../ui/haptics'
import { useApp } from '../app'
import { dropDraft, keepDraft, readDraft } from './training/drafts'
import Figures from './training/Figures.vue'
import { factsOf } from './training/format'
import LogFields from './training/LogFields.vue'
import PlayedExercises from './training/PlayedExercises.vue'

const { result, history } = useApp()
const entry = computed(() => (result.result.status === 'waiting' ? result.result.entry : null))
const facts = computed(() => entry.value && factsOf(entry.value, locale.value))
const entries = computed(() => (history.state.value.status === 'ready' ? history.state.value.entries : []))

const form = ref<HistoryForm>({ partner: '', note: '' })
const errors = ref<HistoryFormError[]>([])
const refused = ref(0)
const saving = ref(false)
const saveFailed = ref(false)
const discardAsked = ref(false)

// Empty for another training than the last one.
watch(() => entry.value?.uuid, (uuid) => {
  if (!uuid) return
  form.value = readDraft('result', uuid) ?? { partner: '', note: '' }
  errors.value = []
  saving.value = saveFailed.value = discardAsked.value = false
}, { immediate: true })

const notice = useTemplateRef<HTMLElement>('notice')

/** The notice stands below the note, out of sight of who has just tapped "Save". */
async function showFailure() {
  haptic('reject')
  await nextTick()
  notice.value?.scrollIntoView?.({ block: 'nearest' })
}

function change(next: HistoryForm) {
  form.value = next
  if (entry.value) keepDraft('result', entry.value.uuid, next)
}

async function save() {
  if (saving.value) return
  saving.value = true
  saveFailed.value = false
  const outcome = await result.save({ ...form.value }).catch(() => ({ result: 'failed' as const }))
  saving.value = false
  if (outcome.result === 'saved') return dropDraft('result')
  errors.value = outcome.result === 'invalid' ? outcome.errors : []
  saveFailed.value = outcome.result === 'failed'
  refused.value++
  if (saveFailed.value) await showFailure()
}

async function discard() {
  discardAsked.value = false
  if (saving.value) return
  dropDraft('result')
  await result.discard()
}
</script>

<template>
  <div v-if="entry && facts" class="flex h-full flex-col bg-bg">
    <div class="min-h-0 flex-1 overflow-y-auto px-6 pt-[calc(24px+env(safe-area-inset-top))] pb-3
      desk:px-(--column) desk:pt-12">
      <!-- Desktop: what was trained at the left, what to add to it at the right. -->
      <div class="flex flex-col gap-5 desk:grid desk:grid-cols-2 desk:items-start desk:gap-16">
      <div class="flex min-w-0 flex-col gap-5">
        <div>
          <p class="text-body-small text-mute wrap-break-word">{{ facts.planName }}</p>
          <h1 class="text-[length:min(var(--text-display),10vw)] leading-[1.1] font-[640] tracking-[-0.01em]">
            {{ t(facts.aborted ? 'result_aborted' : 'result_done') }}
          </h1>
          <p class="text-body-small text-mute">{{ facts.date }}</p>
        </div>
        <!-- The net reaches over the plate, so there is room around it. -->
        <Figures class="my-1" :facts="facts" />
        <template v-if="facts.aborted">
          <div class="flex gap-3 rounded-md border border-rule p-3">
            <Icon name="info" />
            <p class="min-w-0 text-body-small">{{ t('result_aborted_note') }}</p>
          </div>
          <PlayedExercises :exercises="facts.exercises" />
        </template>
      </div>
      <div class="flex min-w-0 flex-col gap-5">
        <LogFields
          :model-value="form"
          :entries="entries"
          :errors="errors"
          :refused="refused"
          @update:model-value="change"
          @typed="(field) => (errors = errors.filter((e) => e.field !== field))"
        />
        <div>
          <div v-if="saveFailed" ref="notice" role="alert">
            <Notice>{{ t('result_save_failed') }}</Notice>
          </div>
          <SheetTextButton @click="discardAsked = !saving">{{ t('result_discard') }}</SheetTextButton>
        </div>
      </div>
      </div>
    </div>
    <BottomBar>
      <PrimaryButton class="w-full" haptics="confirm" :disabled="saving" @click="save">
        {{ t('editor_save') }}
      </PrimaryButton>
    </BottomBar>
    <AppDialog
      :open="discardAsked"
      :title="t('result_discard_title')"
      :confirm-text="t('discard_confirm')"
      :cancel-text="t('result_discard_keep')"
      @confirm="discard"
      @cancel="discardAsked = false"
    >
      {{ t('result_discard_text') }}
    </AppDialog>
  </div>
</template>
