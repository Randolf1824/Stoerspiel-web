<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// All saved trainings, newest first, in groups of a month (SPEC 6.7; LogScreen.kt).
import { computed, inject, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { months, monthSummary } from '../../core/history/overview'
import { clockTime } from '../../core/library/library'
import { locale, t, tn } from '../../i18n'
import EmptyState from '../../ui/components/EmptyState.vue'
import HintLine from '../../ui/components/HintLine.vue'
import IconButton from '../../ui/components/IconButton.vue'
import PageHeader from '../../ui/components/PageHeader.vue'
import PlanRow from '../../ui/components/PlanRow.vue'
import PrimaryButton from '../../ui/components/PrimaryButton.vue'
import SheetTextButton from '../../ui/components/SheetTextButton.vue'
import { useApp } from '../app'
import { NAVIGATOR, useNavigation } from '../navigation/page'
import BackupSheet from './BackupSheet.vue'
import { dayOf, formatStart, monthName, orNone, weekdayOf } from './training/format'

const { history, today } = useApp()
const navigation = useNavigation()
const navigator = inject(NAVIGATOR)

const backup = ref(false)
const entries = computed(() => (history.state.value.status === 'ready' ? history.state.value.entries : []))

const summary = computed(() => {
  const month = monthSummary(entries.value, today.value)
  if (!month) return null
  const time = month.hours > 0 ? t('log_hours', month.hours, month.minutes) : t('log_minutes', month.minutes)
  const name = monthName(month.year, month.month, locale.value, month.otherYear)
  return t('log_summary', name, tn('log_trainings', month.trainings), time)
})

// The list grows while it is scrolled: a log may hold thousands of trainings, and the tab is built at the start.
const STEP = 100
const limit = ref(STEP)
const sorted = computed(() => months(entries.value))
const shown = computed(() => {
  let left = limit.value
  return sorted.value.flatMap((group) => {
    const part = group.entries.slice(0, Math.max(left, 0))
    left -= part.length
    return part.length > 0 ? [{ ...group, entries: part }] : []
  })
})
const more = computed(() => entries.value.length > limit.value)

const end = useTemplateRef<HTMLElement>('end')
let observer: IntersectionObserver | undefined
watch(end, (element) => {
  observer?.disconnect()
  if (!element || typeof IntersectionObserver === 'undefined') return
  observer = new IntersectionObserver((found) => {
    if (!found.some((f) => f.isIntersecting)) return
    limit.value += STEP
    // Looked at anew, in case the end is still in sight.
    observer?.unobserve(element)
    observer?.observe(element)
  }, { rootMargin: '600px' })
  observer.observe(element)
})
onBeforeUnmount(() => observer?.disconnect())

const groups = computed(() => shown.value.map((group) => ({
  key: `${group.year}-${group.month}`,
  title: monthName(group.year, group.month, locale.value, true),
  rows: group.entries.map((entry) => {
    const partner = orNone(entry.partner)
    const with_ = partner === null ? t('log_alone') : t('log_with', partner)
    return {
      uuid: entry.uuid,
      day: dayOf(entry.startedAt),
      weekday: weekdayOf(entry.startedAt),
      startedAt: entry.startedAt,
      planName: entry.planName,
      meta: entry.aborted ? `${t('log_aborted')} · ${with_}` : with_,
      aborted: entry.aborted,
      time: clockTime(entry.totalDuration),
    }
  }),
})))

/** the row whose page is open beside the list */
const open = computed(() => navigator?.state.value.pages[0]?.path)
</script>

<template>
  <div class="@container min-h-full pb-6 desk:mx-auto desk:max-w-300">
    <PageHeader :title="t('nav_log')" :back="false">
      <template #action>
        <IconButton class="mr-2" icon="more" :label="t('backup_title')" @click="backup = true" />
      </template>
    </PageHeader>

    <div class="px-6 desk:px-10">
      <HintLine
        v-if="history.state.value.status === 'failed'"
        class="mt-4"
        :action-text="t('starter_retry')"
        @action="history.load()"
      >
        {{ t('log_failed') }}
      </HintLine>
      <EmptyState
        v-else-if="history.state.value.status === 'ready' && entries.length === 0"
        class="mt-4 desk:mx-auto desk:mt-16 desk:max-w-xl"
        :title="t('log_empty_title')"
        :text="t('log_empty_text')"
      >
        <PrimaryButton class="mt-3 w-full" @click="navigation.showToday()">{{ t('log_empty_action') }}</PrimaryButton>
      </EmptyState>
      <template v-else>
        <p v-if="summary" class="pt-1 text-body-small text-mute">{{ summary }}</p>
        <section v-for="group in groups" :key="group.key">
          <h2 class="pt-5 pb-1 text-label text-mute">{{ group.title }}</h2>
          <!-- Rows out of sight are not drawn: a log may hold thousands. The margin keeps the press layer whole. -->
          <ul>
            <li
              v-for="(row, index) in group.rows"
              :key="row.uuid"
              class="-mx-3 px-3 [contain-intrinsic-size:auto_64px] [content-visibility:auto]"
            >
              <PlanRow
                columns
                :title="row.planName"
                :meta="row.meta"
                :meta-icon="row.aborted ? 'warning' : undefined"
                :divider="index < group.rows.length - 1"
                :current="open === `/log/${row.uuid}`"
                @click="navigation.openLogEntry(row.uuid)"
              >
                <template #leading>
                  <span class="flex min-w-10 shrink-0 flex-col items-center">
                    <span class="sr-only">{{ formatStart(row.startedAt, locale, true) }}</span>
                    <span class="text-counter" aria-hidden="true">{{ row.day }}</span>
                    <span class="text-meta text-mute" aria-hidden="true">{{ t(`weekday_short_${row.weekday}`) }}</span>
                  </span>
                </template>
                <template #trailing><span class="shrink-0 text-body-small">{{ row.time }}</span></template>
              </PlanRow>
            </li>
          </ul>
        </section>
        <!-- Also a button, where the browser cannot tell that the end comes into sight. -->
        <div v-if="more" ref="end">
          <SheetTextButton @click="limit += STEP">{{ t('web_log_more') }}</SheetTextButton>
        </div>
      </template>
    </div>
    <BackupSheet :open="backup" @close="backup = false" />
  </div>
</template>
