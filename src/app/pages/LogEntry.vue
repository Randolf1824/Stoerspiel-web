<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// One training of the log (SPEC 6.7; LogEntryScreen.kt). The view where partner and note are changed slides in over
// it, and they count only with "Apply".
import { computed, nextTick, onScopeDispose, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { historyFormOf, validateHistoryForm, type HistoryForm, type HistoryFormError } from '../../core/history/form'
import type { HistoryEntry } from '../../core/model'
import { locale, t } from '../../i18n'
import AppDialog from '../../ui/components/AppDialog.vue'
import BackButton from '../../ui/components/BackButton.vue'
import HintLine from '../../ui/components/HintLine.vue'
import IconButton from '../../ui/components/IconButton.vue'
import Notice from '../../ui/components/Notice.vue'
import OutlineButton from '../../ui/components/OutlineButton.vue'
import PageHeader from '../../ui/components/PageHeader.vue'
import Icon from '../../ui/icons/Icon.vue'
import { haptic } from '../../ui/haptics'
import { registerOverlay } from '../../ui/overlays'
import { useApp } from '../app'
import { deleteTraining } from '../history/actions'
import { usePage, useUnsavedGuard } from '../navigation/page'
import { dropDraft, keepDraft, readDraft } from './training/drafts'
import EditBar from './training/EditBar.vue'
import Figures from './training/Figures.vue'
import { factsOf, orNone } from './training/format'
import LogFields from './training/LogFields.vue'
import PlayedExercises from './training/PlayedExercises.vue'

const props = defineProps<{ uuid: string }>()
const { history } = useApp()
const page = usePage()

const entries = computed(() => (history.state.value.status === 'ready' ? history.state.value.entries : []))
/** what was read last: the page still shows it while it leaves */
const entry = shallowRef<HistoryEntry | null>(null)
const facts = computed(() => entry.value && factsOf(entry.value, locale.value, true))

const editing = ref<HistoryForm | null>(readDraft('log', props.uuid))
const errors = ref<HistoryFormError[]>([])
const refused = ref(0)
const busy = ref(false)
const saveFailed = ref(false)
const deleteFailed = ref(false)
const deleteAsked = ref(false)
const discardAsked = ref(false)

let gone = false
function leave() {
  if (gone) return
  gone = true
  dropDraft('log')
  page.close({ force: true })
}

watch(() => history.state.value, (state) => {
  if (state.status !== 'ready') return
  const found = state.entries.find((e) => e.uuid === props.uuid)
  if (found) entry.value = found
  else leave()
}, { immediate: true })

const dirty = computed(() => {
  if (!editing.value || !entry.value) return false
  const old = historyFormOf(entry.value)
  return editing.value.partner !== old.partner || editing.value.note !== old.note
})

function stopEditing() {
  editing.value = null
  errors.value = []
  discardAsked.value = saveFailed.value = false
  dropDraft('log')
}

function backFromEditing() {
  if (busy.value) return
  if (dirty.value) discardAsked.value = true
  else stopEditing()
}

// "Back" of the browser closes the inner view first; a tap elsewhere only asks if something would be lost.
let unregister: (() => void) | undefined
watch(() => editing.value !== null, (on) => {
  unregister?.()
  unregister = on ? registerOverlay(backFromEditing) : undefined
}, { immediate: true })
onScopeDispose(() => unregister?.())

useUnsavedGuard(
  () => {
    if (!dirty.value) {
      dropDraft('log')
      return true
    }
    discardAsked.value = true
    return false
  },
  () => dirty.value,
)

function edit() {
  if (!entry.value) return
  editing.value = historyFormOf(entry.value)
  saveFailed.value = deleteFailed.value = false
}

function change(form: HistoryForm) {
  editing.value = form
  keepDraft('log', props.uuid, form)
}

const notice = useTemplateRef<HTMLElement>('notice')

async function apply() {
  if (busy.value || !editing.value) return
  const checked = validateHistoryForm(editing.value)
  saveFailed.value = false
  if (!checked.ok) {
    errors.value = checked.errors
    refused.value++
    return
  }
  busy.value = true
  const saved = await history.edit(props.uuid, checked.partner, checked.note)
  busy.value = false
  if (saved) return stopEditing()
  saveFailed.value = true
  refused.value++
  haptic('reject')
  await nextTick()
  notice.value?.scrollIntoView?.({ block: 'nearest' })
}

async function remove() {
  deleteAsked.value = false
  if (busy.value) return
  busy.value = true
  deleteFailed.value = false
  const deleted = await deleteTraining(history, props.uuid)
  busy.value = false
  if (deleted) leave()
  else deleteFailed.value = true
}
</script>

<template>
  <div class="relative h-full overflow-hidden">
    <div class="flex h-full flex-col desk:max-w-200 desk:pl-4" :inert="editing !== null">
      <div class="flex shrink-0 items-center justify-between pt-4 pr-6 pl-3">
        <BackButton @click="page.close()" />
        <IconButton
          v-if="facts"
          icon="bin"
          :label="t('log_delete')"
          :disabled="busy"
          @click="deleteAsked = true"
        />
      </div>
      <!-- Above what scrolls, so that it is seen from everywhere, like the button that led to it. -->
      <Notice v-if="deleteFailed" class="px-6" role="alert">{{ t('log_delete_failed') }}</Notice>
      <HintLine
        v-if="!facts && history.state.value.status === 'failed'"
        class="m-6"
        :action-text="t('starter_retry')"
        @action="history.load()"
      >
        {{ t('log_failed') }}
      </HintLine>
      <div v-if="facts && entry" class="min-h-0 flex-1 overflow-y-auto px-6 pt-3 pb-6">
        <p class="text-body-small text-mute">{{ facts.date }}</p>
        <h1 class="pt-1 text-title">{{ facts.planName }}</h1>
        <p v-if="facts.aborted" class="flex items-center gap-1 pt-2 text-body-small">
          <Icon name="warning" :size="18" />{{ t('log_aborted') }}
        </p>
        <!-- The net reaches over the plate, so there is room around it. -->
        <Figures class="my-6" :facts="facts" />
        <PlayedExercises :exercises="facts.exercises" />
        <div class="flex flex-col gap-4 pt-5">
          <div>
            <p class="pb-1 text-label text-mute">{{ t('log_partner') }}</p>
            <p class="wrap-anywhere" :class="!orNone(entry.partner) && 'text-mute'">
              {{ orNone(entry.partner) ?? t('log_alone') }}
            </p>
          </div>
          <div>
            <p class="pb-1 text-label text-mute">{{ t('log_note') }}</p>
            <p class="whitespace-pre-wrap wrap-anywhere" :class="!orNone(entry.note) && 'text-mute'">{{
              orNone(entry.note) ?? t('log_no_note')
            }}</p>
          </div>
          <OutlineButton class="w-full desk:w-auto desk:self-start desk:px-8" icon="pencil" @click="edit">{{ t('log_edit') }}</OutlineButton>
        </div>
      </div>
    </div>

    <Transition
      enter-active-class="transition-[translate] duration-250 ease-page"
      leave-active-class="transition-[translate] duration-250 ease-page"
      enter-from-class="translate-x-full"
      leave-to-class="translate-x-full"
    >
      <div v-if="editing && entry" class="absolute inset-0 flex flex-col bg-bg">
        <PageHeader :title="t('log_edit_title')" @back="backFromEditing" />
        <div class="min-h-0 flex-1 overflow-y-auto px-6 pt-2 pb-5 desk:max-w-200 desk:px-10">
          <p class="pb-5 text-body-small text-mute wrap-break-word">{{ facts?.planName }} · {{ facts?.date }}</p>
          <LogFields
            :model-value="editing"
            :entries="entries"
            :errors="errors"
            :refused="refused"
            @update:model-value="change"
            @typed="(field) => (errors = errors.filter((e) => e.field !== field))"
          />
          <div v-if="saveFailed" ref="notice" class="pt-5" role="alert">
            <Notice>{{ t('log_edit_failed') }}</Notice>
          </div>
        </div>
        <EditBar :label="t('entry_apply')" :disabled="busy" @click="apply" />
      </div>
    </Transition>

    <AppDialog
      :open="discardAsked"
      :title="t('discard_title')"
      :confirm-text="t('discard_confirm')"
      :cancel-text="t('discard_keep')"
      @confirm="stopEditing"
      @cancel="discardAsked = false"
    >
      {{ t('log_discard_text') }}
    </AppDialog>
    <AppDialog
      :open="deleteAsked"
      :title="t('log_delete_title')"
      :confirm-text="t('delete_confirm')"
      :cancel-text="t('editor_cancel')"
      confirm-haptics="reject"
      @confirm="remove"
      @cancel="deleteAsked = false"
    >
      {{ t('log_delete_text') }}
    </AppDialog>
  </div>
</template>
