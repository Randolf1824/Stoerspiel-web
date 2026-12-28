<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The week schedule (SPEC 6.8): seven days from Monday, a plan or no training for each.
import { computed, ref } from 'vue'
import type { Weekday } from '../../core/model'
import { isStartable, weekdayOf } from '../../core/schedule/schedule'
import { locale, t } from '../../i18n'
import AppDialog from '../../ui/components/AppDialog.vue'
import AppSheet from '../../ui/components/AppSheet.vue'
import BottomBar from '../../ui/components/BottomBar.vue'
import MiniTable from '../../ui/components/MiniTable.vue'
import Notice from '../../ui/components/Notice.vue'
import PageHeader from '../../ui/components/PageHeader.vue'
import PrimaryButton from '../../ui/components/PrimaryButton.vue'
import SheetHeader from '../../ui/components/SheetHeader.vue'
import Icon from '../../ui/icons/Icon.vue'
import { vPress } from '../../ui/press'
import { useApp } from '../app'
import { useBottomBar, usePage, useUnsavedGuard } from '../navigation/page'
import { createScheduleForm } from './home/schedule'

const app = useApp()
const page = usePage()
useBottomBar()

const form = createScheduleForm(app.library.library, (schedule, replace) =>
  app.library.saveSchedule(schedule, replace))
const { loaded, days, dirty, invalidFile, droppedFields, saving, saveFailed, replaceAsked } = form

const failed = computed(() => app.library.state.value.status === 'failed')
const today = computed(() => weekdayOf(app.today.value))

const discardAsked = ref(false)
useUnsavedGuard(
  () => {
    if (!dirty.value) return true
    discardAsked.value = true
    return false
  },
  () => dirty.value,
)

function discard() {
  discardAsked.value = false
  page.close({ force: true })
}

async function save(replace = false) {
  replaceAsked.value = false
  if (await form.save(replace)) page.close({ force: true })
}

/** stays while the sheet slides out, for its heading */
const picking = ref<Weekday>('mon')
const sheetOpen = ref(false)
function open(day: Weekday) {
  picking.value = day
  sheetOpen.value = true
}

const choices = computed(() => {
  const collator = new Intl.Collator(locale.value)
  const plans = [...app.library.plans.value].sort((a, b) => collator.compare(a.name, b.name))
  return [
    { id: null, name: t('schedule_none'), startable: true },
    ...plans.map((p) => ({ id: p.id, name: p.name, startable: isStartable(p, app.library.exercisesById.value) })),
  ]
})
const chosen = computed(() => days.value.find((row) => row.day === picking.value)?.planId ?? null)
</script>

<template>
  <div class="flex h-full flex-col">
    <PageHeader :title="t('schedule_title')" @back="page.close()" />
    <div class="min-h-0 flex-1 overflow-y-auto px-6 desk:px-(--column)">
      <p v-if="failed" class="py-5 text-body">{{ t('library_failed') }}</p>
      <template v-else-if="loaded">
        <p class="pt-2 pb-4 text-body-small text-mute">{{ t('schedule_intro') }}</p>
        <Notice v-if="invalidFile">{{ t('schedule_invalid') }}</Notice>
        <div class="border-b border-rule @5xl:grid @5xl:grid-cols-7 @5xl:gap-3 @5xl:border-0 @5xl:pt-2">
          <button
            v-for="row in days"
            :key="row.day"
            v-press="{ kind: 'row' }"
            type="button"
            class="flex min-h-16 w-full items-center gap-3 border-t border-rule py-2 text-left desk:hover:bg-ink/4
              @5xl:min-h-52 @5xl:flex-col @5xl:items-start @5xl:justify-start @5xl:rounded-md @5xl:border @5xl:p-3"
            @click="open(row.day)"
          >
            <span class="min-w-8 text-index" aria-hidden="true">{{ t(`weekday_short_${row.day}`) }}</span>
            <span class="sr-only">{{ t(`weekday_${row.day}`) }}</span>
            <span class="flex h-9 w-7.5 shrink-0"><MiniTable v-if="row.planId" /></span>
            <span class="flex min-w-0 flex-1 flex-col gap-0.5 @5xl:w-full">
              <span class="text-body wrap-break-word" :class="!row.planName && 'text-mute'">
                {{ row.planName ?? t('schedule_none') }}
              </span>
              <span v-if="row.problem" class="flex gap-1.5 text-meta">
                <Icon name="warning" :size="16" />
                {{ t(row.problem === 'missing' ? 'schedule_missing' : 'schedule_not_startable') }}
              </span>
              <span v-if="row.day === today" class="text-meta text-accent">{{ t('nav_today') }}</span>
            </span>
            <Icon name="chevron" :size="18" class="text-mute @5xl:hidden" />
          </button>
        </div>
        <Notice v-if="droppedFields.length > 0">{{ t('editor_dropped', droppedFields.join(', ')) }}</Notice>
        <Notice v-if="saveFailed">{{ t('editor_save_failed') }}</Notice>
      </template>
    </div>
    <BottomBar v-if="loaded && !failed">
      <PrimaryButton class="w-full" :disabled="saving" @click="save()">{{ t('editor_save') }}</PrimaryButton>
    </BottomBar>

    <AppSheet v-slot="{ close }" :open="sheetOpen" :label="t(`weekday_${picking}`)" @close="sheetOpen = false">
      <SheetHeader :title="t(`weekday_${picking}`)" :label="t('schedule_title')" />
      <div role="radiogroup" :aria-label="t(`weekday_${picking}`)">
        <button
          v-for="choice in choices"
          :key="choice.id ?? ''"
          v-press="{ kind: 'row' }"
          type="button"
          role="radio"
          :aria-checked="chosen === choice.id"
          class="flex min-h-14 w-full items-center gap-3 border-t border-rule py-2 text-left"
          @click="close(() => form.choose(picking, choice.id))"
        >
          <span class="min-w-0 flex-1">
            <span class="block text-body wrap-break-word">{{ choice.name }}</span>
            <span v-if="!choice.startable" class="block text-meta text-mute">{{ t('schedule_not_startable') }}</span>
          </span>
          <Icon v-if="chosen === choice.id" name="check" :size="20" />
        </button>
      </div>
    </AppSheet>

    <AppDialog
      :open="discardAsked"
      :title="t('discard_title')"
      :confirm-text="t('discard_confirm')"
      :cancel-text="t('discard_keep')"
      @confirm="discard"
      @cancel="discardAsked = false"
    >
      {{ t('schedule_discard_text') }}
    </AppDialog>
    <AppDialog
      :open="replaceAsked"
      :title="t('schedule_replace_title')"
      :confirm-text="t('schedule_replace_confirm')"
      :cancel-text="t('editor_cancel')"
      @confirm="save(true)"
      @cancel="replaceAsked = false"
    >
      {{ t('schedule_replace_text') }}
    </AppDialog>
  </div>
</template>
