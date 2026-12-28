<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The start page (SPEC 6.0): one tap to the training, no statistics.
import { computed } from 'vue'
import { weekdayOf } from '../../core/schedule/schedule'
import { locale, t, tn } from '../../i18n'
import HintLine from '../../ui/components/HintLine.vue'
import LabelText from '../../ui/components/LabelText.vue'
import OutlineButton from '../../ui/components/OutlineButton.vue'
import PlanRow from '../../ui/components/PlanRow.vue'
import PrimaryButton from '../../ui/components/PrimaryButton.vue'
import SheetTextButton from '../../ui/components/SheetTextButton.vue'
import TableSurface from '../../ui/components/TableSurface.vue'
import { vPress } from '../../ui/press'
import { useApp } from '../app'
import { useNavigation } from '../navigation/page'
import { countdownOf } from '../settings'
import { savedDayRows } from './home/schedule'
import { dateLabel, startedLabel, todayModel } from './home/today'

const app = useApp()
const navigation = useNavigation()

const model = computed(() =>
  todayModel(app.library.state.value, app.today.value, countdownOf(app.settings.values), locale.value))
const resume = computed(() => app.training.interrupted.value)

// The desktop has room for the week beside the plan.
const days = computed(() => savedDayRows(app.library.library.value))

const todayDay = computed(() => weekdayOf(app.today.value))
const figures = (entries: number, total: string) => `${entries} ${tn('exercise_word', entries)} · ${total}`

const notice = computed(() => {
  const hint = model.value.notice
  if (!hint) return null
  if (hint.type === 'planMissing') return t('today_plan_missing', hint.id)
  if (hint.type === 'planNotStartable') return t('today_plan_not_startable', hint.name)
  return t('today_schedule_invalid')
})
</script>

<template>
  <div class="px-6 pt-6 pb-6 desk:mx-auto desk:max-w-300 desk:px-10 desk:pt-8">
    <LabelText>{{ dateLabel(app.today.value, locale) }}</LabelText>
    <h1 class="mt-2.5 text-display">{{ t('nav_today') }}</h1>

    <div class="desk:grid desk:grid-cols-[minmax(0,1fr)_20rem] desk:items-start desk:gap-12">
    <div>
    <!-- Before everything else (SPEC 6.0). -->
    <section v-if="resume" class="mt-5 rounded-md border-[1.5px] border-ink p-4">
      <h2 class="text-label">{{ t('resume_title') }}</h2>
      <p class="mt-2 text-section wrap-break-word">{{ resume.planName }}</p>
      <p class="mt-1 text-body-small text-mute">
        {{ t('resume_text', resume.number, resume.count, resume.exercise, resume.remaining,
             startedLabel(resume.startedAt, locale)) }}
      </p>
      <div class="mt-4 flex items-center gap-3">
        <button
          v-press
          type="button"
          class="min-h-12 flex-1 basis-0 rounded-md py-3 text-button"
          @click="app.training.endInterrupted()"
        >
          {{ t('run_stop') }}
        </button>
        <PrimaryButton class="flex-1 basis-0" haptics="confirm" @click="app.training.resumeInterrupted()">
          {{ t('resume_continue') }}
        </PrimaryButton>
      </div>
    </section>

    <p v-if="model.status === 'failed'" class="mt-5 text-body">{{ t('library_failed') }}</p>

    <template v-else-if="model.status !== 'loading'">
      <div v-if="notice" class="mt-5">
        <HintLine :action-text="t('today_open_schedule')" @action="navigation.openSchedule()">{{ notice }}</HintLine>
      </div>

      <template v-if="model.status === 'noPlans'">
        <!-- LeererZustand: the outline of the table that is missing, and one thing to do in it. -->
        <div class="mt-5 border border-dashed border-mute p-1.5">
          <div class="border border-dashed border-mute px-4.5 py-5.5">
            <h2 class="text-section">{{ t('today_empty_title') }}</h2>
            <p class="mt-2 text-body-small text-mute">{{ t('today_empty_text') }}</p>
            <PrimaryButton class="mt-5 w-full" @click="navigation.newPlan()">{{ t('today_create') }}</PrimaryButton>
            <SheetTextButton @click="navigation.scan()">{{ t('today_receive') }}</SheetTextButton>
          </div>
        </div>
      </template>

      <template v-else>
        <!-- Anywhere on the table leads to the details; only the start button does something else. -->
        <div v-if="model.due" class="relative mt-6">
          <TableSurface>
            <div class="flex justify-between gap-3">
              <span class="text-label text-table-mute">{{ t('plan_card_label') }}</span>
              <span class="text-meta text-table-mute underline" aria-hidden="true">{{ t('today_details') }}</span>
            </div>
            <h2 class="mt-2 text-section wrap-break-word">{{ model.due.name }}</h2>
            <p class="mt-1.5 text-body-small text-table-mute">{{ figures(model.due.entries, model.due.total) }}</p>
            <p class="mt-3 line-clamp-4 text-body-small">{{ model.due.exercises.join(' · ') }}</p>
            <template #second>
              <PrimaryButton
                class="relative z-10 w-full"
                haptics="confirm"
                icon="play"
                on-table
                @click="navigation.startTraining(model.due.id)"
              >
                {{ t('start_training') }}
              </PrimaryButton>
            </template>
          </TableSurface>
          <button
            v-press
            type="button"
            class="absolute inset-0 text-table-line"
            :aria-label="`${t('today_details')}: ${model.due.name}`"
            @click="navigation.previewPlan(model.due.id)"
          />
        </div>

        <h2 v-if="!model.due || model.plans.length > 0" class="mt-9 mb-1 text-section">
          {{ t(model.due ? 'today_more' : 'today_choose') }}
        </h2>
        <p v-if="!model.due && model.plans.length === 0" class="text-body-small">{{ t('today_none_startable') }}</p>
        <div class="desk:grid desk:grid-cols-2 desk:gap-4 desk:pt-2">
          <PlanRow
            v-for="(plan, index) in model.plans"
            :key="plan.id"
            class="desk:rounded-md desk:border desk:border-rule desk:px-4 desk:py-2"
            :title="plan.name"
            :meta="figures(plan.entries, plan.total)"
            :divider="index < model.plans.length - 1"
            @click="navigation.previewPlan(plan.id)"
          />
        </div>
      </template>
    </template>
    </div>
    <aside v-if="model.status === 'ready'" class="mt-6 hidden desk:block">
      <h2 class="mb-2 text-section">{{ t('schedule_title') }}</h2>
      <ul class="border-b border-rule">
        <li v-for="row in days" :key="row.day" class="flex min-h-11 items-center gap-3 border-t border-rule py-1.5">
          <span class="min-w-8 text-body-small" :class="row.day === todayDay ? 'text-accent' : 'text-mute'">
            {{ t(`weekday_short_${row.day}`) }}
          </span>
          <span class="min-w-0 flex-1 text-body-small wrap-break-word" :class="!row.planName && 'text-mute'">
            {{ row.planName ?? t('schedule_none') }}
          </span>
        </li>
      </ul>
      <OutlineButton class="mt-4 w-full" icon="pencil" @click="navigation.openSchedule()">
        {{ t('today_open_schedule') }}
      </OutlineButton>
    </aside>
    </div>
  </div>
</template>
