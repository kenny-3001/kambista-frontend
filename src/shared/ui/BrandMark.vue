<script setup lang="ts">
withDefaults(
  defineProps<{
    size?: 'md' | 'lg'
    /** `light` forces the white wordmark, for dark backgrounds in any theme. */
    tone?: 'auto' | 'light'
  }>(),
  { size: 'md', tone: 'auto' },
)

// Files of /public, served as they are. Bound (not written in the template) so
// the build does not try to bundle them.
const ICON = '/logo-icon.png'
const WORDMARK = '/logo-wordmark.png'
const WORDMARK_LIGHT = '/logo-wordmark-dark.png'
</script>

<template>
  <span class="inline-flex items-center" :class="size === 'lg' ? 'gap-3.5' : 'gap-2.5'">
    <img
      :src="ICON"
      alt=""
      width="94"
      height="106"
      :class="size === 'lg' ? 'h-12' : 'h-8'"
      class="w-auto transition-transform duration-500 ease-[var(--ease-spring)] group-hover/brand:scale-110 group-hover/brand:-rotate-6"
    />
    <!-- The wordmark has two versions: navy for light pages, white for dark ones. -->
    <img
      :src="WORDMARK"
      alt=""
      width="239"
      height="50"
      :class="[size === 'lg' ? 'h-6' : 'h-[17px]', tone === 'light' ? 'hidden' : 'dark:hidden']"
      class="w-auto"
    />
    <img
      :src="WORDMARK_LIGHT"
      alt=""
      width="239"
      height="50"
      :class="[
        size === 'lg' ? 'h-6' : 'h-[17px]',
        tone === 'light' ? 'block' : 'hidden dark:block',
      ]"
      class="w-auto"
    />
    <span class="sr-only">Kambista</span>
  </span>
</template>
