<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The preview of an import and its errors: nothing is written before "Take over" (SPEC 4.9, 6.6).
import { computed, ref } from 'vue'
import type { ImportItem, Resolution } from '../../core/importing/importMerge'
import { t, tn } from '../../i18n'
import AppSheet from '../../ui/components/AppSheet.vue'
import BackButton from '../../ui/components/BackButton.vue'
import BottomBar from '../../ui/components/BottomBar.vue'
import FiguresTable from '../../ui/components/FiguresTable.vue'
import Notice from '../../ui/components/Notice.vue'
import PlanRow from '../../ui/components/PlanRow.vue'
import PrimaryButton from '../../ui/components/PrimaryButton.vue'
import SheetHeader from '../../ui/components/SheetHeader.vue'
import Icon from '../../ui/icons/Icon.vue'
import { vPress } from '../../ui/press'
import { useApp } from '../app'
import IssueList from './share/IssueList.vue'

const RESOLUTIONS: Record<Resolution, { label: string; text: string }> = {
  keepBoth: { label: 'import_keep_both', text: 'import_keep_both_text' },
  overwrite: { label: 'import_overwrite', text: 'import_overwrite_text' },
  skip: { label: 'import_skip', text: 'import_skip_text' },
}
const ERRORS = { changed: 'import_changed', failed: 'import_failed', failedPartly: 'import_failed_partly' } as const

const imports = useApp().imports
const view = computed(() => imports.view.value)

const closeOnly = computed(() => view.value?.status === 'refused' || view.value?.status === 'nothingNew')
const dropped = computed(() => view.value?.warnings.filter((w) => w.code === 'schema.unknown_field') ?? [])
const notes = computed(() => view.value?.warnings.filter((w) => w.code !== 'schema.unknown_field') ?? [])

const origin = computed(() => {
  const source = view.value?.source
  if (source?.type === 'qr') return tn('import_from_codes', source.parts)
  return t(source?.type === 'file' ? 'import_from_file' : 'import_from_app')
})

const refusal = computed(() => {
  const source = view.value?.source
  if (source?.type === 'qr') return t('import_refused_code')
  if (source?.type === 'file' && source.name) return t('import_refused_file', source.name)
  return t('import_refused_unnamed')
})

// The key of the conflict whose choices are open; the item is looked up so that it shows the current choice.
const choosing = ref<string | null>(null)
const chosen = computed<ImportItem | undefined>(() => view.value?.conflicts.find((c) => c.key === choosing.value))

const kind = (item: ImportItem) => t(item.type === 'plan' ? 'import_plan_differs' : 'import_exercise_differs')

function main() {
  if (closeOnly.value) imports.close()
  else void imports.confirm()
}
</script>

<template>
  <div v-if="view" class="flex h-full flex-col bg-bg pt-4">
    <div class="pl-3">
      <BackButton :text="t(closeOnly ? 'share_close' : 'scan_cancel')" @click="imports.close()" />
    </div>
    <div class="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
      <template v-if="view.status === 'refused'">
        <h1 class="my-4 text-title">{{ t('import_refused_title') }}</h1>
        <p class="mb-5 text-body wrap-anywhere">{{ refusal }}</p>
        <IssueList :issues="view.issues" />
      </template>

      <template v-else>
        <p class="mt-3 text-meta text-mute">{{ origin }}</p>
        <h1 class="text-title wrap-break-word">{{ view.title ?? t('import_examples') }}</h1>
        <div aria-live="polite">
          <Notice v-if="view.error">{{ t(ERRORS[view.error]) }}</Notice>
        </div>
        <template v-if="view.status !== 'loading'">
          <div class="mt-12 mb-5">
            <FiguresTable
              :figure="String(view.exercises)"
              :figure-label="tn('exercise_word', view.exercises)"
              :details="[
                [String(view.added), t('import_new')],
                [String(view.conflicts.length), tn('conflict_word', view.conflicts.length)],
              ]"
            />
          </div>
          <p v-if="view.status === 'nothingNew'" class="text-body">{{ t('import_nothing_new') }}</p>
          <PlanRow
            v-for="(item, index) in view.conflicts"
            :key="item.key"
            :title="item.name"
            :divider="index < view.conflicts.length - 1"
            @click="choosing = item.key"
          >
            <template #details>
              <span class="block text-meta text-mute">{{ kind(item) }}</span>
              <span class="block text-meta text-mute">
                {{ t(RESOLUTIONS[item.resolution ?? 'keepBoth'].label) }}
              </span>
            </template>
            <template #trailing><Icon name="chevron" class="text-mute" /></template>
          </PlanRow>
          <template v-if="dropped.length > 0">
            <h2 class="mt-5 mb-2 text-body-small">{{ t('import_dropped') }}</h2>
            <IssueList :issues="dropped" />
          </template>
          <template v-if="notes.length > 0">
            <h2 class="mt-5 mb-2 text-body-small">{{ t('import_notes') }}</h2>
            <IssueList :issues="notes" />
          </template>
        </template>
      </template>
    </div>

    <BottomBar v-if="view.status !== 'loading'">
      <div class="flex flex-col">
        <PrimaryButton :disabled="view.busy" :haptics="closeOnly ? undefined : 'confirm'" @click="main">
          {{ t(closeOnly ? 'share_close' : 'import_confirm') }}
        </PrimaryButton>
      </div>
    </BottomBar>

    <AppSheet :open="chosen !== undefined" :label="chosen?.name ?? ''" @close="choosing = null">
      <template #default="{ close }">
        <template v-if="chosen">
          <SheetHeader :title="chosen.name" />
          <div role="radiogroup" :aria-label="chosen.name">
            <button
              v-for="option in chosen.options"
              :key="option"
              v-press="{ kind: 'row' }"
              type="button"
              role="radio"
              :aria-checked="option === chosen.resolution"
              class="flex min-h-24 w-full items-center gap-3 border-t border-rule py-2 text-left"
              @click="close(() => imports.choose(chosen!.key, option))"
            >
              <span class="min-w-0 flex-1">
                <span class="block text-body">{{ t(RESOLUTIONS[option].label) }}</span>
                <span class="block text-body-small text-mute">{{ t(RESOLUTIONS[option].text) }}</span>
              </span>
              <span class="flex w-8 justify-center"><Icon v-if="option === chosen.resolution" name="check" /></span>
            </button>
          </div>
        </template>
      </template>
    </AppSheet>
  </div>
</template>
