<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The exercise editor (SPEC 6.2; ExerciseEditorScreen.kt and ExerciseEditorViewModel.kt of the app). The diagram
// builder (6.3) lies over it. What is needed every time stands on the page, everything else is a row with its value
// that opens one choice in a sheet; "Save" stays at the bottom.
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { emptyDiagram } from '../../core/diagram/edit'
import { formatDuration } from '../../core/duration'
import {
  emptyExerciseForm, exerciseFormOf, parsedDuration, validateExercise, type ExerciseField, type ExerciseForm,
  type FormError,
} from '../../core/editing/exerciseForm'
import { clockTime } from '../../core/library/library'
import { CATEGORIES, PLAY_STYLES, RUBBERS } from '../../core/model'
import type { Category, Diagram, Exercise, Language, PlayStyle, Rubber } from '../../core/model'
import { nameKey } from '../../core/slug/names'
import { uniqueSlug } from '../../core/slug/slug'
import { t } from '../../i18n'
import DiagramBuilder from '../../ui/builder/DiagramBuilder.vue'
import AppDialog from '../../ui/components/AppDialog.vue'
import AppSheet from '../../ui/components/AppSheet.vue'
import AppTextField from '../../ui/components/AppTextField.vue'
import BottomBar from '../../ui/components/BottomBar.vue'
import ChoiceRow from '../../ui/components/ChoiceRow.vue'
import Notice from '../../ui/components/Notice.vue'
import PageHeader from '../../ui/components/PageHeader.vue'
import PrimaryButton from '../../ui/components/PrimaryButton.vue'
import SelectRow from '../../ui/components/SelectRow.vue'
import SheetHeader from '../../ui/components/SheetHeader.vue'
import Stepper from '../../ui/components/Stepper.vue'
import TextSheet from '../../ui/components/TextSheet.vue'
import ValueRow from '../../ui/components/ValueRow.vue'
import DiagramView from '../../ui/diagram/DiagramView.vue'
import { useApp } from '../app'
import { takenIds, takenNames } from '../library/library'
import { useBottomBar, useNavigation, usePage, useUnsavedGuard } from '../navigation/page'
import { sameValue } from './library/equal'
import { errorMessage } from './library/errorTexts'
import { categoryKey, playStyleKey, rubberKey } from './library/filters'

const props = defineProps<{ id?: string }>()

const app = useApp()
const nav = useNavigation()
const page = usePage()
useBottomBar()
const isNew = props.id === undefined

const status = ref<'loading' | 'ready' | 'missing'>('loading')
// A new exercise has no duration yet, as in the app.
const form = shallowRef<ExerciseForm>({ ...emptyExerciseForm(), duration: '' })
// What the form looked like when it was loaded; the difference is what is not saved.
const initial = shallowRef(form.value)
let original: Exercise | null = null
const droppedFields = ref<string[]>([])
const errors = shallowRef<readonly FormError[]>([])
const saving = ref(false)
const saveFailed = ref(false)
// A new exercise takes its id from the name until the user chooses one.
let idChosen = false

// Read once: a later reading of the folder must not undo what was typed.
const stop = watch(() => app.library.state.value, (state) => {
  if (state.status === 'loading' || status.value !== 'loading') return
  if (state.status === 'failed') status.value = 'missing'
  else if (isNew) status.value = 'ready'
  else {
    const id = app.library.currentId('exercise', props.id!)
    const file = state.library.exercises.find((f) => f.status === 'valid' && f.document.id === id)
    if (file?.status !== 'valid') status.value = 'missing'
    else {
      original = file.document
      initial.value = form.value = exerciseFormOf(file.document)
      droppedFields.value = file.warnings.flatMap((w) =>
        (w.code === 'schema.unknown_field' && w.args.field ? [w.args.field] : []))
      status.value = 'ready'
    }
  }
}, { immediate: true })
watch(status, (value) => value !== 'loading' && stop(), { immediate: true })

const dirty = computed(() => !sameValue(form.value, initial.value))

/** The error of a field is out of date once the field changes; the id depends on the name. */
function change(field: ExerciseField | null, next: Partial<ExerciseForm>) {
  form.value = { ...form.value, ...next }
  errors.value = errors.value.filter((e) => e.field !== field && !(field === 'name' && e.field === 'id'))
  saveFailed.value = false
}

const files = () => app.library.library.value?.exercises ?? []

function changeName(name: string) {
  change('name', isNew && !idChosen ? { name, id: uniqueSlug(name, takenIds(files())) } : { name })
}

function changeId(id: string) {
  idChosen = true
  change('id', { id })
}

const errorsOf = (field: ExerciseField) =>
  errors.value.filter((e) => e.field === field).map((e) => errorMessage(e.code, e.args))

const duration = computed(() => parsedDuration(form.value) ?? null)

// ---- choices in sheets ----
type Picker = 'category' | 'duration' | 'description' | 'id'
const picker = ref<Picker | null>(null)

const LANGUAGES: (Language | null)[] = [null, 'de', 'en']
const languageOptions = computed(() => LANGUAGES.map((value) =>
  ({ value, label: t(value ? `language_${value}` : 'editor_language_none') })))
const playStyleOptions = computed(() =>
  PLAY_STYLES.map((value) => ({ value, label: t(playStyleKey(value)), icon: value })))
const rubberOptions = computed(() => RUBBERS.map((value) => ({ value, label: t(rubberKey(value)), icon: value })))

function chooseCategory(category: Category) {
  change('category', { category })
}

function chooseLanguage(value: unknown) {
  const next = { ...form.value }
  if (value === 'de' || value === 'en') next.language = value
  else delete next.language
  replace(next)
}

/** For a change that removes a field. */
function replace(next: ExerciseForm) {
  form.value = next
  saveFailed.value = false
}

const description = computed(() =>
  form.value.description.split('\n').find((line) => line.trim() !== '') ?? t('editor_none'))

// ---- the drawing ----
const building = ref(false)
const noDiagram = emptyDiagram()

function drawn(diagram: Diagram | undefined) {
  const next = { ...form.value }
  if (diagram) next.diagram = diagram
  else delete next.diagram
  replace(next)
  building.value = false
}

// ---- saving and leaving ----
const scroller = useTemplateRef<HTMLElement>('scroller')
const FIELD_ORDER: ExerciseField[] = ['name', 'category', 'duration', 'description', 'id', 'file']

/** A refused save brings the first message into view. */
async function showRefusal() {
  await nextTick()
  const first = FIELD_ORDER.find((field) => errors.value.some((e) => e.field === field)) ?? 'file'
  scroller.value?.querySelector(`[data-field="${first}"]`)?.scrollIntoView?.({ block: 'nearest' })
}

async function save() {
  if (saving.value || status.value !== 'ready') return
  // A name that was double before stays allowed as long as it is not changed.
  const renamed = isNew || nameKey(form.value.name) !== nameKey(initial.value.name)
  const result = validateExercise(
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
  const saved = await app.library.saveExercise(result.exercise, original)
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
  (status.value === 'ready' ? t(isNew ? 'editor_title_new' : 'editor_title_edit') : ''))
const categoryLabel = (value: Category | null) => t(value ? categoryKey(value) : 'editor_category_none')
</script>

<template>
  <div class="flex h-full flex-col">
    <PageHeader class="shrink-0" :title="title" @back="page.close()" />
    <p v-if="status === 'missing'" class="px-6 py-4 text-body desk:px-(--column)">{{ t('editor_missing') }}</p>
    <template v-else-if="status === 'ready'">
      <div ref="scroller" class="min-h-0 flex-1 overflow-y-auto px-6 pt-2 pb-6 desk:px-(--column)">
        <!-- Wide: the form at the left, the drawing stays in view at the right. -->
        <div
          class="flex flex-col gap-2 @min-[40rem]:grid @min-[40rem]:grid-cols-[minmax(0,1fr)_minmax(0,min(40%,22rem))]
            @min-[40rem]:gap-x-8
            @min-[40rem]:*:col-start-1"
        >
          <div data-field="name">
            <AppTextField
              :label="t('editor_name')"
              :model-value="form.name"
              :error="errorsOf('name').join(' ')"
              @update:model-value="changeName"
            />
          </div>
          <div data-field="category">
            <ValueRow
              :label="t('library_category')"
              :value="categoryLabel(form.category)"
              :errors="errorsOf('category')"
              data-row="category"
              @click="picker = 'category'"
            />
          </div>
          <div data-field="duration" class="border-b border-rule pb-2">
            <Stepper
              :label="t('editor_duration')"
              :model-value="duration"
              :display="duration === null ? form.duration : clockTime(duration)"
              :errors="errorsOf('duration')"
              @update:model-value="change('duration', { duration: formatDuration($event) })"
              @type="picker = 'duration'"
            />
          </div>
          <div>
            <ValueRow
              :label="t('editor_diagram')"
              :value="form.diagram ? t('editor_diagram_arrows', form.diagram.arrows.length) : t('editor_none')"
              data-row="diagram"
              @click="building = true"
            />
          </div>
          <button
            type="button"
            class="block h-60 w-full rounded-md desk:cursor-pointer @min-[40rem]:sticky @min-[40rem]:top-0
              @min-[40rem]:col-start-2! @min-[40rem]:row-span-20 @min-[40rem]:row-start-1
              @min-[40rem]:h-[min(34rem,65dvh)] @min-[40rem]:self-start"
            :class="!form.diagram && 'hidden @min-[40rem]:block'"
            :aria-label="t('editor_diagram')"
            @click="building = true"
          >
            <DiagramView class="size-full" :diagram="form.diagram ?? noDiagram" :animated="!building" />
          </button>
          <!-- The code shows the saved exercise, so it is only offered when that is what the page shows. -->
          <ValueRow
            v-if="!isNew && !dirty"
            :label="t('share_exercise_label')"
            :value="t('share_exercise')"
            data-row="share"
            @click="nav.shareExercise(form.id)"
          />

          <h2 class="pt-5 text-section">{{ t('editor_section_more') }}</h2>
          <SelectRow
            :label="t('library_play_style')"
            :options="playStyleOptions"
            :model-value="form.playStyles"
            multiple
            @update:model-value="change(null, { playStyles: $event as PlayStyle[] })"
          />
          <SelectRow
            :label="t('library_rubber')"
            :options="rubberOptions"
            :model-value="form.rubbers"
            multiple
            @update:model-value="change(null, { rubbers: $event as Rubber[] })"
          />
          <SelectRow
            :label="t('editor_language')"
            :options="languageOptions"
            :model-value="form.language ?? null"
            @update:model-value="chooseLanguage"
          />
          <div data-field="description">
            <ValueRow
              :label="t('editor_description')"
              :value="description"
              :errors="errorsOf('description')"
              data-row="description"
              @click="picker = 'description'"
            />
          </div>
          <div data-field="id">
            <!-- The id of an existing exercise is not typed; it follows the name (SPEC 6.2). -->
            <ValueRow
              :label="t('editor_id')"
              :value="form.id"
              :errors="errorsOf('id')"
              :action-text="isNew ? t('editor_id_change') : undefined"
              :clickable="isNew"
              data-row="id"
              @click="picker = 'id'"
            />
          </div>
          <Notice v-if="droppedFields.length > 0">{{ t('editor_dropped', droppedFields.join(', ')) }}</Notice>
          <div data-field="file" role="alert">
            <Notice v-for="error in errorsOf('file')" :key="error">{{ error }}</Notice>
            <Notice v-if="saveFailed">{{ t('editor_save_failed') }}</Notice>
          </div>
        </div>
      </div>
      <BottomBar>
        <PrimaryButton class="w-full" haptics="confirm" :disabled="saving" data-save @click="save">
          {{ t('editor_save') }}
        </PrimaryButton>
      </BottomBar>
    </template>

    <AppSheet
      v-slot="{ close }"
      :open="picker === 'category'"
      :label="t('library_category')"
      @close="picker = null"
    >
      <SheetHeader :title="t('library_category')" />
      <div role="radiogroup" :aria-label="t('library_category')">
        <ChoiceRow
          v-for="category in CATEGORIES"
          :key="category"
          :label="t(categoryKey(category))"
          :icon="category"
          :selected="form.category === category"
          @click="close(() => chooseCategory(category))"
        />
      </div>
    </AppSheet>
    <TextSheet
      :open="picker === 'duration'"
      :label="t('editor_duration')"
      :value="form.duration"
      :placeholder="t('editor_duration_hint')"
      @done="change('duration', { duration: $event })"
      @close="picker = null"
    />
    <TextSheet
      :open="picker === 'description'"
      :label="t('editor_description')"
      :value="form.description"
      multiline
      @done="change('description', { description: $event })"
      @close="picker = null"
    />
    <TextSheet
      :open="picker === 'id'"
      :label="t('editor_id')"
      :value="form.id"
      @done="changeId"
      @close="picker = null"
    />
    <DiagramBuilder
      v-if="building"
      :diagram="form.diagram ?? noDiagram"
      @done="drawn"
      @cancel="building = false"
    />
    <AppDialog
      :open="discardAsked"
      :title="t('discard_title')"
      :confirm-text="t('discard_confirm')"
      :cancel-text="t('discard_keep')"
      @confirm="discard"
      @cancel="discardAsked = false"
    >
      {{ t('discard_text') }}
    </AppDialog>
  </div>
</template>
