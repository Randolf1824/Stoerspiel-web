<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// PlanVorschau: a plan with all its exercises and pauses; the pencil leads to the editor (SPEC 6.0).
import { computed, watch } from 'vue'
import { t, tn } from '../../i18n'
import BackButton from '../../ui/components/BackButton.vue'
import BottomBar from '../../ui/components/BottomBar.vue'
import FiguresTable from '../../ui/components/FiguresTable.vue'
import IconButton from '../../ui/components/IconButton.vue'
import DiagramView from '../../ui/diagram/DiagramView.vue'
import ListRow from '../../ui/components/ListRow.vue'
import Notice from '../../ui/components/Notice.vue'
import PrimaryButton from '../../ui/components/PrimaryButton.vue'
import { useApp } from '../app'
import { useBottomBar, useNavigation, usePage } from '../navigation/page'
import { countdownOf } from '../settings'
import PlanTable from './home/PlanTable.vue'
import { currentPlanId, previewModel } from './home/preview'

const props = defineProps<{ id: string }>()
const page = usePage()
const navigation = useNavigation()
const app = useApp()
useBottomBar()

const since = app.library.repository.renames.length
const plan = computed(() => {
  // Read first: the renames are only new when the library is.
  const plans = app.library.plans.value
  const id = currentPlanId(props.id, app.library.repository.renames, since)
  // The old id as long as the folder has not been read again.
  return plans.find((p) => p.id === id) ?? plans.find((p) => p.id === props.id)
})
const loading = computed(() => app.library.state.value.status === 'loading')
// Deleted elsewhere while it was shown: the page closes once it is on top (as on Android).
let shown = false
watch([plan, loading, page.isTop], () => {
  if (plan.value) shown = true
  else if (shown && !loading.value && page.isTop.value) page.close({ force: true })
}, { immediate: true })

const diagramOf = (index: number) =>
  app.library.exercisesById.value.get(plan.value?.entries[index]?.exercise ?? '')?.diagram
const countdown = computed(() => countdownOf(app.settings.values))
const model = computed(() =>
  plan.value ? previewModel(plan.value, app.library.exercisesById.value, countdown.value) : null)
const details = computed((): [string, string][] => {
  const { rows, pauses } = model.value!
  return [[String(rows.length), tn('exercise_word', rows.length)], [String(pauses), tn('break_word', pauses)]]
})
</script>

<template>
  <div class="flex h-full flex-col pt-4 desk:pt-6">
    <div class="pl-3 desk:pl-[calc(var(--column)-12px)]"><BackButton @click="page.close()" /></div>
    <div class="min-h-0 flex-1 overflow-y-auto px-6 pb-6 desk:px-(--column)">
      <p v-if="!plan && !loading" class="py-5 text-body">{{ t('plan_editor_missing') }}</p>
      <template v-else-if="plan && model">
        <div class="flex items-center gap-3 pt-3">
          <h1 class="min-w-0 flex-1 text-title wrap-break-word">{{ plan.name }}</h1>
          <!-- A plan with a missing exercise cannot be sent (SPEC 4.7). -->
          <IconButton
            v-if="model.complete"
            icon="share"
            :label="t('share_plan')"
            @click="navigation.sharePlan(plan.id)"
          />
          <IconButton icon="pencil" :label="t('plan_editor_title_edit')" @click="navigation.openPlan(plan.id)" />
        </div>
        <!--
          Wide: the description and the exercises at the left, the figures and the start button at the right. So a
          long description cannot push the button out of the window.
        -->
        <div
          class="@3xl:grid @3xl:grid-cols-[minmax(0,1fr)_20rem] @3xl:grid-rows-[auto_1fr] @3xl:items-start
            @3xl:gap-x-10 desk:@3xl:grid-cols-[minmax(0,1fr)_24rem]"
        >
        <p
          v-if="plan.description"
          class="mt-3 text-body-small whitespace-pre-wrap text-mute @3xl:col-start-1 @3xl:row-start-1"
          v-text="plan.description"
        />
        <aside class="@3xl:sticky @3xl:top-0 @3xl:col-start-2 @3xl:row-span-2 @3xl:row-start-1">
          <!-- The net reaches over the plate, so there is room around it. -->
          <FiguresTable
            class="mt-9 mb-5 @3xl:mt-8 desk:@3xl:hidden"
            :figure="model.total"
            :figure-label="t('plan_total')"
            :details="details"
          />
          <!-- On the desktop the table stands upright, as high as the window leaves room above the button. -->
          <PlanTable
            class="mx-auto mt-8 mb-5 hidden h-[clamp(15rem,100dvh-19rem,44rem)]
              w-[clamp(14rem,(100dvh-19rem)*2/3,100%)] desk:@3xl:block"
            :model="model"
          />
          <Notice v-if="!model.complete">{{ t('preview_incomplete') }}</Notice>
          <div class="hidden @3xl:block">
            <p v-if="countdown !== null" class="mb-3 text-meta text-mute">{{ t('preview_countdown', countdown) }}</p>
            <PrimaryButton
              class="w-full"
              haptics="confirm"
              icon="play"
              :disabled="!model.complete"
              @click="navigation.startTraining(plan.id)"
            >
              {{ t('preview_start') }}
            </PrimaryButton>
          </div>
        </aside>
        <div class="min-w-0 @3xl:col-start-1 @3xl:row-start-2 @3xl:pt-4">
        <ListRow
          v-for="(row, index) in model.rows"
          :key="row.number"
          :title="row.title"
          :meta="row.duration === undefined ? t('plan_entry_missing')
            : t(row.switch ? 'plan_entry_switch' : 'plan_entry_single')"
          :clickable="false"
          :divider="index < model.rows.length - 1"
        >
          <template #leading>
            <span class="min-w-5.5 text-index text-accent">{{ row.number }}</span>
            <DiagramView
              v-if="diagramOf(index)"
              class="hidden h-14 w-10 shrink-0 @3xl:block"
              :diagram="diagramOf(index)!"
              thumbnail
            />
            <span v-else class="hidden w-10 shrink-0 @3xl:block" />
          </template>
          <template #trailing>
            <span class="flex flex-col items-end gap-0.5">
              <span v-if="row.duration" class="text-body">{{ row.duration }}</span>
              <span v-if="row.pause" class="text-meta text-mute">{{ t('plan_entry_pause', row.pause) }}</span>
            </span>
          </template>
        </ListRow>
        </div>
        </div>
      </template>
    </div>
    <!-- A plan with a missing exercise cannot be started (SPEC 4.8). -->
    <BottomBar v-if="plan && model" class="@3xl:hidden!">
      <p v-if="countdown !== null" class="mb-3 text-meta text-mute">{{ t('preview_countdown', countdown) }}</p>
      <PrimaryButton
        class="w-full"
        haptics="confirm"
        icon="play"
        :disabled="!model.complete"
        @click="navigation.startTraining(plan.id)"
      >
        {{ t('preview_start') }}
      </PrimaryButton>
    </BottomBar>
  </div>
</template>
