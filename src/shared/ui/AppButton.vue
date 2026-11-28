<script setup lang="ts">
withDefaults(
  defineProps<{
    type?: 'button' | 'submit'
    /**
     * surface: white (the card color in dark) with brand text, for tinted panels.
     * ghost: brand text only, for a quiet action next to a main one.
     */
    variant?: 'primary' | 'secondary' | 'surface' | 'ghost'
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
      'group/btn inline-flex h-11 items-center justify-center gap-2 rounded-lg text-[15px] transition-[background-color,border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:active:scale-100',
      variant === 'primary'
        ? 'bg-brand px-5 font-semibold text-on-brand shadow-sm hover:bg-brand-hover hover:shadow-md disabled:bg-disabled disabled:text-disabled-ink disabled:shadow-none'
        : variant === 'surface'
          ? 'bg-surface px-5 font-semibold text-brand-ink shadow-sm hover:shadow-md disabled:text-disabled-ink disabled:shadow-none'
          : variant === 'ghost'
            ? 'px-3 font-semibold text-brand-ink hover:bg-brand-soft disabled:text-disabled-ink disabled:hover:bg-transparent'
            : 'bg-brand-soft px-5 font-semibold text-brand-ink shadow-sm hover:bg-brand/20 hover:shadow-md disabled:bg-disabled disabled:text-disabled-ink disabled:shadow-none disabled:hover:bg-disabled',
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
