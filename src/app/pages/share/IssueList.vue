<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Where and what, for every error: "Line 14, column 9 · entries[3].exercise". Plain text only (SPEC 4.9).
import type { Issue } from '../../../core/model'
import { t } from '../../../i18n'
import { fileMessage } from './issueText'

// More of them would only be noise; the first ones tell what kind of thing it is.
const SHOWN = 5

defineProps<{ issues: Issue[] }>()

function where(issue: Issue): string {
  const position = issue.line === undefined ? '' : t('import_position', issue.line, issue.column ?? 1)
  return [position, issue.path].filter(Boolean).join(' · ')
}
</script>

<template>
  <div>
    <ul>
      <li v-for="(issue, index) in issues.slice(0, SHOWN)" :key="index" class="border-t border-rule py-3">
        <p v-if="where(issue)" class="text-meta text-mute wrap-anywhere">{{ where(issue) }}</p>
        <p class="text-body-small wrap-anywhere">{{ fileMessage(issue) }}</p>
      </li>
    </ul>
    <p v-if="issues.length > SHOWN" class="text-meta text-mute">{{ t('import_more', issues.length - SHOWN) }}</p>
  </div>
</template>
