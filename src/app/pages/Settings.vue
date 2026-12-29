<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The settings page (SPEC 6.10, 6.5, 5.4, 11.2, 11.3).
import { computed, ref } from 'vue'
import { version } from '../../../package.json'
import { t, type LanguagePreference } from '../../i18n'
import AppSheet from '../../ui/components/AppSheet.vue'
import ChoiceRow from '../../ui/components/ChoiceRow.vue'
import ListRow from '../../ui/components/ListRow.vue'
import Notice from '../../ui/components/Notice.vue'
import PrimaryButton from '../../ui/components/PrimaryButton.vue'
import Segments from '../../ui/components/Segments.vue'
import SheetHeader from '../../ui/components/SheetHeader.vue'
import StepButton from '../../ui/components/StepButton.vue'
import SwitchRow from '../../ui/components/SwitchRow.vue'
import { useApp } from '../app'
import { useNavigation } from '../navigation/page'
import { COUNTDOWN_RANGE, type Appearance } from '../settings'
import BackupSheet from './BackupSheet.vue'
import LicencesSheet from './home/LicencesSheet.vue'
import SoundsSheet from './home/SoundsSheet.vue'

/** Shown as text only (SPEC §9). */
const REPOSITORY = 'https://github.com/Randolf1824/Stoerspiel-web'

const app = useApp()
const { settings, dataFolder } = app
const navigation = useNavigation()

const sheet = ref<'sounds' | 'background' | 'language' | 'folder' | 'backup' | 'licences' | null>(null)

const appearances = computed(() => (['light', 'dark', 'system'] as const)
  .map((value: Appearance) => ({ value, label: t(`appearance_${value}`) })))

const LANGUAGE_KEYS: Record<LanguagePreference, string> =
  { system: 'language_system', de: 'language_german', en: 'language_english' }
const languages = Object.keys(LANGUAGE_KEYS) as LanguagePreference[]

const folder = computed(() => {
  const state = dataFolder.state.value
  return state.status === 'ready' && state.mode === 'folder' ? state.name : null
})
const folderMeta = computed(() =>
  folder.value === null ? t('web_settings_folder_browser') : t('web_settings_folder_named', folder.value))

/** `step` is called in the click, which the folder picker needs. */
async function changeFolder(step: Promise<void>) {
  await step
  await app.refresh()
}
function chooseFolder() {
  void changeFolder(dataFolder.choose())
  sheet.value = null
}
function useBrowserStorage() {
  void changeFolder(dataFolder.useBrowser())
  sheet.value = null
}

const stepCountdown = (by: number) =>
  void settings.update({ countdownSeconds: settings.values.countdownSeconds + by })
</script>

<template>
  <div class="px-6 pt-6 pb-6 desk:mx-auto desk:max-w-300 desk:px-10 desk:pt-8">
    <h1 class="text-display wrap-break-word">{{ t('nav_settings') }}</h1>

    <div class="desk:columns-2 desk:gap-16">
    <section class="break-inside-avoid desk:flow-root">
      <h2 class="mt-9 mb-2 text-section">{{ t('settings_training') }}</h2>
      <SwitchRow
        :model-value="settings.values.countdownOn"
        :label="t('settings_countdown')"
        @update:model-value="settings.update({ countdownOn: $event })"
      />
      <div v-if="settings.values.countdownOn" class="flex min-h-18 items-center gap-2 border-t border-rule">
        <span class="min-w-0 flex-1 text-body">{{ t('settings_countdown_time') }}</span>
        <StepButton
          symbol="−"
          :label="t('settings_countdown_less')"
          :disabled="settings.values.countdownSeconds <= COUNTDOWN_RANGE.min"
          @click="stepCountdown(-1)"
        />
        <span class="min-w-16 text-center text-counter" aria-live="polite">
          {{ t('settings_seconds', settings.values.countdownSeconds) }}
        </span>
        <StepButton
          symbol="+"
          :label="t('settings_countdown_more')"
          :disabled="settings.values.countdownSeconds >= COUNTDOWN_RANGE.max"
          @click="stepCountdown(1)"
        />
      </div>
      <SwitchRow
        :model-value="settings.values.warning"
        :label="t('settings_warning')"
        :meta="t('settings_warning_meta')"
        @update:model-value="settings.update({ warning: $event })"
      />
      <div class="border-t border-rule">
        <ListRow :title="t('settings_sounds')" :meta="t('settings_sounds_meta')" @click="sheet = 'sounds'" />
      </div>
      <SwitchRow
        class="border-t-0!"
        :model-value="settings.values.keepScreenOn"
        :label="t('settings_screen_on')"
        :meta="t('settings_screen_on_meta')"
        @update:model-value="settings.update({ keepScreenOn: $event })"
      />
      <div class="border-t border-rule">
        <ListRow
          :title="t('settings_background')"
          :meta="t('web_settings_background_meta')"
          @click="sheet = 'background'"
        />
      </div>
    </section>
    <section class="break-inside-avoid desk:flow-root">
      <h2 class="mt-9 mb-2 text-section">{{ t('settings_appearance') }}</h2>
      <Segments
        class="py-2"
        :options="appearances"
        :model-value="settings.values.appearance"
        :label="t('settings_appearance')"
        @update:model-value="settings.update({ appearance: $event })"
      />
      <ListRow
        :title="t('settings_language')"
        :meta="t(LANGUAGE_KEYS[settings.values.language])"
        @click="sheet = 'language'"
      />
    </section>
    <section class="break-inside-avoid desk:flow-root">
      <h2 class="mt-9 mb-2 text-section">{{ t('settings_data') }}</h2>
      <ListRow :title="t('schedule_title')" :meta="t('settings_schedule_meta')" @click="navigation.openSchedule()" />
      <ListRow
        :title="t('settings_data_folder')"
        :meta="folderMeta"
        :clickable="dataFolder.supported"
        @click="sheet = 'folder'"
      />
      <ListRow :title="t('backup_title')" :meta="t('backup_settings_meta')" @click="sheet = 'backup'" />
      <ListRow :title="t('settings_examples')" :meta="t('settings_examples_meta')" @click="app.imports.addExamples()" />
      <Notice v-if="dataFolder.choiceFailed.value">{{ t('onboarding_choice_failed') }}</Notice>
      <p class="mt-3 text-body-small text-mute">{{ t('web_settings_storage_note') }}</p>
    </section>
    <section class="break-inside-avoid desk:flow-root">
      <h2 class="mt-9 mb-2 text-section">{{ t('settings_about') }}</h2>
      <div class="flex flex-col gap-1 py-2">
        <p class="text-body">Störspiel {{ version }}</p>
        <p class="text-body-small text-mute">GPL-3.0-or-later · Randy Bartels</p>
        <p class="text-body-small break-all text-mute">{{ REPOSITORY }}</p>
      </div>
      <ListRow :title="t('settings_licences')" :meta="t('settings_licences_meta')" @click="sheet = 'licences'" />
    </section>
    </div>

    <SoundsSheet :open="sheet === 'sounds'" @close="sheet = null" />
    <LicencesSheet :open="sheet === 'licences'" @close="sheet = null" />
    <BackupSheet :open="sheet === 'backup'" @close="sheet = null" />

    <AppSheet
      v-slot="{ close }"
      :open="sheet === 'background'"
      :label="t('web_hint_training_title')"
      @close="sheet = null"
    >
      <SheetHeader :title="t('web_hint_training_title')" />
      <p class="text-body-small text-mute">{{ t('web_hint_training_text') }}</p>
      <PrimaryButton class="mt-6 w-full" @click="close()">{{ t('run_done') }}</PrimaryButton>
    </AppSheet>

    <AppSheet :open="sheet === 'language'" :label="t('settings_language')" @close="sheet = null">
      <SheetHeader :title="t('settings_language')" />
      <div role="radiogroup" :aria-label="t('settings_language')">
        <ChoiceRow
          v-for="language in languages"
          :key="language"
          :label="t(LANGUAGE_KEYS[language])"
          :selected="settings.values.language === language"
          @click="sheet = null; settings.update({ language })"
        />
      </div>
    </AppSheet>

    <AppSheet :open="sheet === 'folder'" :label="t('settings_data_folder')" @close="sheet = null">
      <SheetHeader :title="t('settings_data_folder')" :meta="t('web_settings_folder_text')" />
      <ChoiceRow :label="t('web_settings_folder_browser')" :selected="folder === null" @click="useBrowserStorage" />
      <ChoiceRow
        :label="folder === null ? t('web_settings_folder_choose') : t('web_settings_folder_named', folder)"
        :selected="folder !== null"
        @click="chooseFolder"
      />
    </AppSheet>
  </div>
</template>
