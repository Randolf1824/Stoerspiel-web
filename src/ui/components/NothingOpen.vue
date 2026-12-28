<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The pane beside a list while no page is open (SPEC 6.11).
import { t } from '../../i18n'
</script>

<template>
  <div class="flex size-full items-center justify-center p-6 text-body text-mute">{{ t('nothing_open') }}</div>
</template>
