<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<template>
  <!-- The main action of a page, always in reach at its lower edge; on the desktop at the right and no wider than a
       button needs to be. -->
  <div
    class="shrink-0 border-t border-rule bg-bg px-6 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] desk:relative desk:flex
      desk:justify-end desk:border-t-0 desk:px-(--column) desk:before:absolute desk:before:-inset-x-[100vw] desk:before:top-0
      desk:before:border-t desk:before:border-rule"
  >
    <div class="desk:w-80"><slot /></div>
  </div>
</template>
