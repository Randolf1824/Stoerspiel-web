<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The editor for one plan (SPEC 6.4; PlanEditorScreen.kt and PlanEditorViewModel.kt of the app), built like the
// exercise editor: the name on the page, the entries with their times and the total, "Save" always in reach.
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { RIGHT_HANDED, type Handedness } from '../../core/diagram/mirror'
import {
  addEntry, emptyPlanForm, moveEntry, planFormOf, removeEntry, validatePlan, type PlanField, type PlanForm,
  type PlanFormError,
} from '../../core/editing/planForm'
import { clockTime, planTotal, type Listed } from '../../core/library/library'
import type { Exercise, Plan } from '../../core/model'
import { nameKey } from '../../core/slug/names'
import { uniqueSlug } from '../../core/slug/slug'
import { t } from '../../i18n'
import AppDialog from '../../ui/components/AppDialog.vue'
import AppTextField from '../../ui/components/AppTextField.vue'
import BottomBar from '../../ui/components/BottomBar.vue'
import EmptyState from '../../ui/components/EmptyState.vue'
import Notice from '../../ui/components/Notice.vue'
import OutlineButton from '../../ui/components/OutlineButton.vue'
import PageHeader from '../../ui/components/PageHeader.vue'
import PrimaryButton from '../../ui/components/PrimaryButton.vue'
import TextSheet from '../../ui/components/TextSheet.vue'
import ValueRow from '../../ui/components/ValueRow.vue'
import { useApp } from '../app'
import { takenIds, takenNames } from '../library/library'
import { useBottomBar, useNavigation, usePage, useUnsavedGuard } from '../navigation/page'
import { countdownOf } from '../settings'
import { entryRows } from './library/entries'
import EntryList from './library/EntryList.vue'
import EntrySheet, { type EntryDraft } from './library/EntrySheet.vue'
import { sameValue } from './library/equal'
import { errorMessage } from './library/errorTexts'
import ExercisePicker from './library/ExercisePicker.vue'
import { useWindow } from './library/useWindow'

const props = defineProps<{ id?: string }>()

const app = useApp()
const nav = useNavigation()
const page = usePage()
useBottomBar()
const { fontScale } = useWindow()
const isNew = props.id === undefined

const status = ref<'loading' | 'ready' | 'missing'>('loading')
const form = shallowRef<PlanForm>(emptyPlanForm())
/** by exercise id; saved with the plan, but not in its file (SPEC 4.5) */
const hands = shallowRef<ReadonlyMap<string, Handedness>>(new Map())
// What was loaded; the difference is what is not saved.
const initial = shallowRef(form.value)
const initialHands = shallowRef(hands.value)
let original: Plan | null = null
const droppedFields = ref<string[]>([])
const errors = shallowRef<readonly PlanFormError[]>([])
const saving = ref(false)
const saveFailed = ref(false)
// A new plan takes its id from the name until the user chooses one.
let idChosen = false

const sheet = shallowRef<EntryDraft | null>(null)
const sheetOpen = ref(false)
const picking = ref(false)

// An exercise can be renamed in its editor over this one; the plan must not keep the old id (SPEC 6.2). Renames from
// before this editor was opened do not concern it.
let followed = app.library.repository.renames.length
function follow() {
  const renames = app.library.repository.renames
  for (const rename of renames.slice(followed)) {
    if (rename.kind !== 'exercise') continue
    const id = (old: string) => (old === rename.from ? rename.to : old)
    const moved = (of: PlanForm): PlanForm =>
      ({ ...of, entries: of.entries.map((e) => ({ ...e, exercise: id(e.exercise) })) })
    const keys = (of: ReadonlyMap<string, Handedness>) => new Map([...of].map(([k, v]) => [id(k), v]))
    form.value = moved(form.value)
    initial.value = moved(initial.value)
    hands.value = keys(hands.value)
    initialHands.value = keys(initialHands.value)
    if (sheet.value) sheet.value = { ...sheet.value, form: moved(sheet.value.form) }
  }
  followed = renames.length
}

// Read once: a later reading of the folder must not undo what was typed.
function load() {
  const state = app.library.state.value
  follow()
  if (state.status === 'loading' || status.value !== 'loading') return
  if (state.status === 'failed') status.value = 'missing'
  else if (isNew) status.value = 'ready'
  else {
    const id = app.library.currentId('plan', props.id!)
    const file = state.library.plans.find((f) => f.status === 'valid' && f.document.id === id)
    if (file?.status !== 'valid') status.value = 'missing'
    else {
      original = file.document
      initial.value = form.value = planFormOf(file.document)
      initialHands.value = hands.value = app.leftHanded.of(id)
      droppedFields.value = file.warnings.flatMap((w) =>
        (w.code === 'schema.unknown_field' && w.args.field ? [w.args.field] : []))
      status.value = 'ready'
    }
  }
}
watch(() => app.library.state.value, load, { immediate: true, flush: 'sync' })

const exercises = computed(() => app.library.exercisesById.value)
const rows = computed(() => entryRows(form.value, exercises.value))
const total = computed(() =>
  planTotal(form.value.entries, exercises.value, countdownOf(app.settings.values)))
const listed = computed<Listed<Exercise>[]>(() => (app.library.library.value?.exercises ?? []).flatMap((file) =>
  (file.status === 'valid'
    ? [{ item: file.document, fileName: file.fileName, lastModified: file.lastModified }]
    : [])))

const dirty = computed(() =>
  !sameValue(form.value, initial.value) || !sameValue(hands.value, initialHands.value))

/** The error of a field is out of date once the field changes; the id depends on the name. */
function change(field: PlanField, next: PlanForm) {
  form.value = next
  errors.value = errors.value.filter((e) => e.field !== field && !(field === 'name' && e.field === 'id'))
  saveFailed.value = false
}

const files = () => app.library.library.value?.plans ?? []

function changeName(name: string) {
  const next = { ...form.value, name }
  change('name', isNew && !idChosen ? { ...next, id: uniqueSlug(name, takenIds(files())) } : next)
}

function changeId(id: string) {
  idChosen = true
  change('id', { ...form.value, id })
}

const errorsOf = (field: PlanField) =>
  errors.value.filter((e) => e.field === field).map((e) => errorMessage(e.code, e.args))

const description = computed(() =>
  form.value.description.split('\n').find((line) => line.trim() !== '') ?? t('editor_none'))
const typing = ref<'description' | 'id' | null>(null)

// ---- entries ----
function openEntry(index: number) {
  const entry = form.value.entries[index]
  if (!entry) return
  sheet.value = { index, form: form.value, hands: hands.value.get(entry.exercise) ?? { ...RIGHT_HANDED } }
  sheetOpen.value = true
}

function applyEntry() {
  const draft = sheet.value
  const entry = draft?.form.entries[draft.index]
  if (!draft || !entry) return
  const next = new Map(hands.value)
  if (draft.hands.leftA || draft.hands.leftB) next.set(entry.exercise, draft.hands)
  else next.delete(entry.exercise)
  hands.value = next
  change('entries', draft.form)
}

function removeOpened() {
  if (sheet.value) change('entries', removeEntry(form.value, sheet.value.index))
}

function add(ids: string[]) {
  change('entries', ids.reduce(addEntry, form.value))
  picking.value = false
}

// ---- saving and leaving ----
const scroller = useTemplateRef<HTMLElement>('scroller')
const FIELD_ORDER: PlanField[] = ['name', 'entries', 'description', 'id', 'file']

async function showRefusal() {
  await nextTick()
  const first = FIELD_ORDER.find((field) => errors.value.some((e) => e.field === field)) ?? 'file'
  scroller.value?.querySelector(`[data-field="${first}"]`)?.scrollIntoView?.({ block: 'nearest' })
}

async function save() {
  if (saving.value || status.value !== 'ready') return
  // A name that was double before stays allowed as long as it is not changed.
  const renamed = isNew || nameKey(form.value.name) !== nameKey(initial.value.name)
  const result = validatePlan(
    form.value,
    isNew ? takenIds(files()) : new Set(),
    renamed ? takenNames(files(), original?.id) : new Set(),
  )
  if (!result.ok) {
    errors.value = result.errors
    void showRefusal()
    return
  }
  saving.value = true
  errors.value = []
  saveFailed.value = false
  const saved = await app.library.savePlan(result.plan, original, hands.value)
  if (saved.result === 'saved') {
    page.close({ force: true })
    return
  }
  saving.value = false
  if (saved.result === 'idTaken') errors.value = [{ field: 'id', code: 'id.taken', args: {} }]
  else saveFailed.value = true
  void showRefusal()
}

const discardAsked = ref(false)
useUnsavedGuard(
  () => {
    // What lies over the plan closes first.
    if (picking.value) {
      picking.value = false
      return false
    }
    if (!dirty.value || saving.value) return true
    discardAsked.value = true
    return false
  },
  () => dirty.value,
)

function discard() {
  discardAsked.value = false
  page.close({ force: true })
}

const title = computed(() =>
  (status.value === 'ready' ? t(isNew ? 'plan_editor_title_new' : 'plan_editor_title_edit') : ''))
</script>

<template>
  <div class="relative flex h-full flex-col overflow-clip">
    <div class="flex min-h-0 flex-1 flex-col" :inert="picking">
      <PageHeader class="shrink-0" :title="title" @back="page.close()" />
      <p v-if="status === 'missing'" class="px-6 py-4 text-body desk:px-(--column)">{{ t('plan_editor_missing') }}</p>
      <template v-else-if="status === 'ready'">
        <div ref="scroller" class="min-h-0 flex-1 overflow-y-auto px-6 pt-2 pb-6 desk:px-(--column)">
          <!-- Wide: the exercises at the left, name and further details at the right. -->
          <div
            class="flex flex-col gap-2 @3xl:grid @3xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]
              @3xl:grid-rows-[auto_1fr] @3xl:items-start @3xl:gap-x-10"
          >
            <div data-field="name" class="@3xl:col-start-2 @3xl:row-start-1">
              <AppTextField
                :label="t('editor_name')"
                :model-value="form.name"
                :error="errorsOf('name').join(' ')"
                @update:model-value="changeName"
              />
            </div>
            <div class="flex min-w-0 flex-col gap-2 @3xl:col-start-1 @3xl:row-span-2 @3xl:row-start-1">
            <div class="flex flex-wrap items-end justify-between gap-x-3 pt-3">
              <h2 class="text-label text-mute">{{ t('library_entries', rows.length) }}</h2>
              <p class="text-meta text-mute" data-total>
                {{ t(total.complete ? 'plan_total_pauses' : 'plan_total_partial', clockTime(total.duration)) }}
              </p>
            </div>
            <EmptyState v-if="rows.length === 0" class="my-2" :title="t('plan_no_entries')" />
            <EntryList
              :rows="rows"
              :scroller="scroller"
              :large="fontScale > 1.3"
              @open="openEntry"
              @remove="change('entries', removeEntry(form, $event))"
              @move="(from, to) => change('entries', moveEntry(form, from, to))"
            />
            <div data-field="entries">
              <Notice v-for="error in errorsOf('entries')" :key="error">{{ error }}</Notice>
            </div>
            <OutlineButton class="mt-2 w-full desk:w-auto desk:self-start desk:px-8" icon="plus" data-add-exercise @click="picking = true">
              {{ t('plan_add_exercise') }}
            </OutlineButton>
            <Notice v-if="rows.some((row) => row.pauseIgnored)">{{ t('plan_pause_ignored') }}</Notice>
            </div>

            <div class="flex flex-col gap-2 @3xl:col-start-2 @3xl:row-start-2">

            <h2 class="pt-5 text-section">{{ t('editor_section_more') }}</h2>
            <div data-field="description">
              <ValueRow
                :label="t('editor_description')"
                :value="description"
                :errors="errorsOf('description')"
                data-row="description"
                @click="typing = 'description'"
              />
            </div>
            <div data-field="id">
              <!-- The id of an existing plan is not typed; it follows the name (SPEC 6.2). -->
              <ValueRow
                :label="t('editor_id')"
                :value="form.id"
                :errors="errorsOf('id')"
                :action-text="isNew ? t('editor_id_change') : undefined"
                :clickable="isNew"
                data-row="id"
                @click="typing = 'id'"
              />
            </div>
            <Notice v-if="droppedFields.length > 0">{{ t('editor_dropped', droppedFields.join(', ')) }}</Notice>
            <div data-field="file" role="alert">
              <Notice v-for="error in errorsOf('file')" :key="error">{{ error }}</Notice>
              <Notice v-if="saveFailed">{{ t('editor_save_failed') }}</Notice>
            </div>
            </div>
          </div>
        </div>
        <BottomBar>
          <PrimaryButton class="w-full" haptics="confirm" :disabled="saving" data-save @click="save">
            {{ t('editor_save') }}
          </PrimaryButton>
        </BottomBar>
      </template>
    </div>

    <Transition
      enter-active-class="transition-[translate] duration-250 ease-page"
      leave-active-class="transition-[translate] duration-250 ease-page"
      enter-from-class="translate-x-full"
      leave-to-class="translate-x-full"
    >
      <ExercisePicker
        v-if="picking"
        :exercises="listed"
        :taken="form.entries.length"
        @add="add"
        @close="picking = false"
      />
    </Transition>

    <EntrySheet
      v-if="sheet"
      :open="sheetOpen"
      :draft="sheet"
      :exercises="exercises"
      @change="sheet = $event"
      @apply="applyEntry"
      @remove="removeOpened"
      @edit="nav.openExercise($event)"
      @close="sheetOpen = false"
    />
    <TextSheet
      :open="typing === 'description'"
      :label="t('editor_description')"
      :value="form.description"
      multiline
      @done="change('description', { ...form, description: $event })"
      @close="typing = null"
    />
    <TextSheet
      :open="typing === 'id'"
      :label="t('editor_id')"
      :value="form.id"
      @done="changeId"
      @close="typing = null"
    />
    <AppDialog
      :open="discardAsked"
      :title="t('discard_title')"
      :confirm-text="t('discard_confirm')"
      :cancel-text="t('discard_keep')"
      @confirm="discard"
      @cancel="discardAsked = false"
    >
      {{ t('plan_discard_text') }}
    </AppDialog>
  </div>
</template>
