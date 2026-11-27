<script setup lang="ts">
withDefaults(
  defineProps<{
    type?: 'button' | 'submit'
    variant?: 'primary' | 'secondary'
    /** Shows a spinner and blocks new clicks while an action runs. */
    loading?: boolean
    disabled?: boolean
  }>(),
  { type: 'button', variant: 'primary', loading: false, disabled: false },
)
</script>

<template>
  <button
    :type="type"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
    :class="[
      'inline-flex h-11 items-center justify-center gap-2 rounded-lg px-5 text-[15px] active:scale-[0.98] disabled:cursor-not-allowed disabled:shadow-none disabled:active:scale-100',
      variant === 'primary'
        ? 'bg-brand font-semibold text-on-brand hover:-translate-y-px hover:bg-brand-hover hover:shadow-lift disabled:translate-y-0 disabled:bg-disabled disabled:text-disabled-ink'
        : 'border border-line-strong bg-surface font-medium text-ink hover:border-brand hover:bg-brand-soft disabled:text-disabled-ink disabled:hover:border-line-strong disabled:hover:bg-surface',
    ]"
  >
    <svg
      v-if="loading"
      class="size-4 animate-spin"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity="0.25" stroke-width="3" />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        stroke-width="3"
        stroke-linecap="round"
      />
    </svg>
    <slot />
  </button>
</template>
