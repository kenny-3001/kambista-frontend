<script setup lang="ts">
withDefaults(defineProps<{ size?: 'md' | 'lg' }>(), { size: 'md' })
</script>

<template>
  <span class="inline-flex items-center gap-2.5">
    <svg :class="size === 'lg' ? 'size-7' : 'size-6.5'" viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="7" class="fill-brand" />
      <path
        d="M8 11h10l-3-3M20 17H10l3 3"
        fill="none"
        stroke="#fff"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
    <span :class="['font-bold tracking-tight', size === 'lg' ? 'text-xl' : 'text-lg']">
      Kambista
    </span>
  </span>
</template>
