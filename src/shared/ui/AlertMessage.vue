<script setup lang="ts">
import { computed } from 'vue'

import type { AlertTone } from './alert'

const props = defineProps<{ tone: AlertTone }>()

const styles: Record<AlertTone, string> = {
  error: 'bg-danger-soft text-danger-ink',
  warning: 'bg-warning-soft text-warning-ink',
  success: 'bg-brand-soft text-brand-ink',
}

// Errors interrupt screen readers; notices are announced politely.
const role = computed(() => (props.tone === 'error' ? 'alert' : 'status'))
</script>

<template>
  <div
    :role="role"
    :class="[
      'flex animate-slide-down gap-2.5 rounded-lg px-3.5 py-3 text-sm leading-snug',
      styles[tone],
    ]"
  >
    <svg
      class="mt-px size-4.5 flex-none"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path v-if="tone === 'success'" d="M5 12.5l4.5 4.5L19 7.5" />
      <template v-else-if="tone === 'warning'">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </template>
      <template v-else>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v5M12 16h.01" />
      </template>
    </svg>
    <span><slot /></span>
  </div>
</template>
