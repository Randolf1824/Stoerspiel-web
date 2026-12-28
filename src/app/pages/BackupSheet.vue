<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Export and import of the training log (SPEC 5.2, 6.7, 11.2; BackupSheet.kt and HistoryBackupViewModel.kt). With a
// data folder both go to `history/`; with the browser storage both files are downloaded and a picked one is read.
import { computed, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { historyJsonName } from '../../core/history/files'
import { t, tn } from '../../i18n'
import AppDialog from '../../ui/components/AppDialog.vue'
import AppSheet from '../../ui/components/AppSheet.vue'
import ListRow from '../../ui/components/ListRow.vue'
import LoadingBar from '../../ui/components/LoadingBar.vue'
import Notice from '../../ui/components/Notice.vue'
import PrimaryButton from '../../ui/components/PrimaryButton.vue'
import SheetHeader from '../../ui/components/SheetHeader.vue'
import SheetTextButton from '../../ui/components/SheetTextButton.vue'
import Icon from '../../ui/icons/Icon.vue'
import { showSnackbar } from '../../ui/snackbar'
import { useApp } from '../app'
import {
  exportLog, importableFiles, previewCounts, readBackup, readLogFile, type ExportOutcome, type LogPreview,
} from '../history/backup'
import { UNREADABLE } from '../importing/session'
import { download } from '../sharing'
import IssueList from './share/IssueList.vue'

/** There may be an export for every day of many years; at first so few that the row below them is in view. */
const FILES_AT_FIRST = 7
const FILES_MORE = 20

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { history, dataFolder } = useApp()

type Step =
  | { type: 'menu' }
  /** names is null if the folder cannot be read */
  | { type: 'files'; names: string[] | null }
  | LogPreview
type Work = 'listing' | 'reading' | 'exporting' | 'importing'

const step = shallowRef<Step>({ type: 'menu' })
const work = ref<Work | null>(null)
const error = ref<string | null>(null)
const replaceAsked = ref(false)
/** names the files; it is the one the user is asked about */
const day = shallowRef(new Date())
const shownFiles = ref(FILES_AT_FIRST)
/** as they were when the import began: the log changes under it */
const frozen = shallowRef<{ added: number; known: number } | null>(null)
/** another number each time, so that a read that is out of date is dropped */
let visit = 0

const folder = () => dataFolder.folderStore()
const inBrowser = computed(() => folder() === null)
const writing = () => work.value === 'exporting' || work.value === 'importing'

watch(() => props.open, (open) => {
  visit++
  if (writing()) return
  work.value = null
  replaceAsked.value = false
  if (!open) return
  step.value = { type: 'menu' }
  error.value = null
  frozen.value = null
  day.value = new Date()
}, { immediate: true })

const log = computed(() => {
  const state = history.state.value
  if (state.status !== 'ready') return state.status
  return state.entries.length === 0 ? 'empty' : 'ready'
})
const exportName = computed(() => historyJsonName(day.value).replace(/\.json$/, ''))
const counts = computed(() => {
  const current = step.value
  if (current.type !== 'preview') return null
  if (frozen.value) return frozen.value
  const uuids = history.uuids()
  return uuids && previewCounts(current.file, uuids)
})
const problem = computed(() => {
  if (error.value) return t(error.value)
  return log.value === 'failed' ? t('log_failed') : ''
})
const workText = computed(() => (work.value ? t(`backup_${work.value}`) : ''))
const dropped = computed(() => warningsOf(true))
const noted = computed(() => warningsOf(false))

function warningsOf(unknown: boolean) {
  const current = step.value
  if (current.type !== 'preview') return []
  return current.warnings.filter((w) => (w.code === 'schema.unknown_field') === unknown)
}

const unreadable = computed(() => {
  const current = step.value
  return current.type === 'refused' && current.issues.length === 1 && current.issues[0]!.code === UNREADABLE
})

/** Ends a write. A failure must not be lost, so it is a message if the sheet is gone meanwhile. */
function fail(key: string) {
  work.value = null
  if (props.open) error.value = key
  else showSnackbar(t(key), { error: true })
}

function succeed(message: string) {
  work.value = null
  if (props.open) emit('close')
  showSnackbar(message)
}

const FAILURES: Partial<Record<ExportOutcome, string>> = {
  tooLarge: 'backup_too_large',
  refused: 'backup_refused',
  failed: 'backup_failed',
  failedPartly: 'backup_failed_partly',
}

async function runExport(overwrite: boolean) {
  const state = history.state.value
  if (work.value || state.status !== 'ready' || state.entries.length === 0) return
  if (!overwrite) day.value = new Date()
  replaceAsked.value = false
  error.value = null
  work.value = 'exporting'
  const store = folder()
  const outcome = await exportLog(state.entries, store, day.value, overwrite, download)
    .catch((): ExportOutcome => 'failed')
  if (outcome === 'done') return succeed(t(store ? 'backup_exported' : 'web_backup_exported'))
  const failure = FAILURES[outcome]
  if (failure) return fail(failure)
  work.value = null
  // The question is only asked while the sheet is there; nothing was written.
  replaceAsked.value = outcome === 'exists' && props.open
}

async function read<T>(kind: Work, task: () => Promise<T>, done: (value: T) => void) {
  const current = visit
  work.value = kind
  error.value = null
  const value = await task()
  if (current !== visit) return
  work.value = null
  done(value)
}

const input = useTemplateRef<HTMLInputElement>('input')

/** Leads to the files, also back from a preview. With the browser storage there are none to list. */
function chooseFile() {
  const store = folder()
  if (work.value) return
  if (!store) return input.value?.click()
  shownFiles.value = FILES_AT_FIRST
  step.value = { type: 'files', names: [] }
  void read('listing', () => importableFiles(store), (names) => (step.value = { type: 'files', names }))
}

function back() {
  frozen.value = null
  error.value = null
  if (inBrowser.value) step.value = { type: 'menu' }
  else chooseFile()
}

function openFile(name: string) {
  const store = folder()
  if (!store || work.value) return
  void read('reading', () => readBackup(store, name), (preview) => (step.value = preview))
}

function picked(event: Event) {
  const element = event.target as HTMLInputElement
  const file = element.files?.[0]
  // The same file can be picked again.
  element.value = ''
  if (!file || work.value) return
  void read('reading', () => readLogFile(file), (preview) => (step.value = preview))
}

async function takeOver() {
  const current = step.value
  const merge = counts.value
  if (current.type !== 'preview' || !merge || merge.added === 0 || work.value) return
  frozen.value = merge
  error.value = null
  work.value = 'importing'
  const added = await history.import(current.file.entries)
  if (added === null) {
    frozen.value = null
    return fail('import_failed')
  }
  succeed(tn('backup_imported', added))
}
</script>

<template>
  <AppSheet v-slot="{ close }" :open="open" :label="t('backup_title')" @close="emit('close')">
    <input ref="input" type="file" accept=".json,application/json" hidden @change="picked" />

    <template v-if="step.type === 'menu'">
      <SheetHeader :title="t('backup_title')" />
      <p class="pb-4 text-body-small text-mute">{{ t(inBrowser ? 'web_backup_text' : 'backup_text') }}</p>
      <Notice v-if="problem" role="alert">{{ problem }}</Notice>
      <LoadingBar v-if="work" :text="workText" />
      <ListRow
        :class="(work || log !== 'ready') && 'opacity-38'"
        :title="t('backup_export')"
        :meta="log === 'empty'
          ? t('backup_export_empty')
          : t('backup_export_meta', (inBrowser ? '' : 'history/') + exportName)"
        :clickable="!work && log === 'ready'"
        :aria-disabled="Boolean(work) || log !== 'ready'"
        @click="runExport(false)"
      >
        <template #leading><Icon name="export" /></template>
      </ListRow>
      <ListRow
        :class="work && 'opacity-38'"
        :title="t('backup_import')"
        :meta="t('backup_import_meta')"
        :clickable="!work"
        :divider="false"
        @click="chooseFile"
      >
        <template #leading><Icon name="import" /></template>
        <template #trailing><Icon name="chevron" class="text-mute" /></template>
      </ListRow>
    </template>

    <template v-else-if="step.type === 'files'">
      <SheetHeader :title="t('backup_import')" :meta="t('backup_files_meta')" />
      <LoadingBar v-if="work" :text="workText" />
      <Notice v-if="step.names === null">{{ t('backup_files_failed') }}</Notice>
      <p v-else-if="step.names.length === 0 && !work" class="pb-4 text-body-small text-mute">
        {{ t('backup_files_none') }}
      </p>
      <ListRow
        v-for="name in (step.names ?? []).slice(0, shownFiles)"
        :key="name"
        :title="name"
        :clickable="!work"
        @click="openFile(name)"
      >
        <template #trailing><Icon name="chevron" class="text-mute" /></template>
      </ListRow>
      <ListRow
        v-if="(step.names?.length ?? 0) > shownFiles"
        :title="t('backup_files_older')"
        @click="shownFiles += FILES_MORE"
      />
      <ListRow
        :title="t('backup_files_other')"
        :meta="t('backup_files_other_meta')"
        :clickable="!work"
        :divider="false"
        @click="input?.click()"
      >
        <template #trailing><Icon name="chevron" class="text-mute" /></template>
      </ListRow>
    </template>

    <template v-else-if="step.type === 'preview'">
      <SheetHeader :title="t('backup_preview')" :meta="step.name" />
      <Notice v-if="problem" role="alert">{{ problem }}</Notice>
      <div v-if="counts" class="flex flex-col gap-2 border-t border-rule py-4" aria-live="polite">
        <p>{{ tn('backup_new', counts.added) }}</p>
        <p class="text-mute">{{ t('backup_known', counts.known) }}</p>
        <p v-if="counts.added === 0">{{ t('import_nothing_new') }}</p>
      </div>
      <template v-if="dropped.length">
        <p class="pt-5 pb-2 text-body-small">{{ t('import_dropped') }}</p>
        <IssueList :issues="dropped" />
      </template>
      <template v-if="noted.length">
        <p class="pt-5 pb-2 text-body-small">{{ t('import_notes') }}</p>
        <IssueList :issues="noted" />
      </template>
      <LoadingBar v-if="work" :text="workText" />
      <PrimaryButton
        class="mt-4 w-full"
        haptics="confirm"
        :disabled="!counts?.added || work !== null"
        @click="takeOver"
      >
        {{ counts?.added ? tn('backup_take_over', counts.added) : t('import_confirm') }}
      </PrimaryButton>
      <SheetTextButton v-if="!work" @click="back">{{ t('editor_back') }}</SheetTextButton>
    </template>

    <template v-else>
      <SheetHeader :title="t('import_refused_title')" :meta="unreadable ? step.name : undefined" />
      <p class="pb-4 wrap-anywhere">
        {{ unreadable ? t('backup_unreadable') : t('backup_refused_file', step.name) }}
      </p>
      <IssueList v-if="!unreadable" :issues="step.issues" />
      <PrimaryButton class="mt-4 w-full" @click="close()">{{ t('share_close') }}</PrimaryButton>
      <SheetTextButton @click="back">{{ t('editor_back') }}</SheetTextButton>
    </template>
  </AppSheet>
  <AppDialog
    :open="open && replaceAsked"
    :title="t('backup_replace_title')"
    :confirm-text="t('import_overwrite')"
    :cancel-text="t('editor_cancel')"
    @confirm="runExport(true)"
    @cancel="replaceAsked = false"
  >
    {{ t('backup_replace_text', exportName) }}
  </AppDialog>
</template>
