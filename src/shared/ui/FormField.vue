<script setup lang="ts">
import { computed, ref } from 'vue'

const model = defineModel<string>({ required: true })

const props = withDefaults(
  defineProps<{
    id: string
    label: string
    type?: 'text' | 'email' | 'password' | 'date'
    autocomplete?: string
    error?: string
    hint?: string
    /** Adds a button to show or hide a password. */
    revealable?: boolean
    /** Another element that describes the field, such as a list of rules. */
    describedBy?: string
  }>(),
  {
    type: 'text',
    autocomplete: undefined,
    error: undefined,
    hint: undefined,
    revealable: false,
    describedBy: undefined,
  },
)

const revealed = ref(false)
const inputType = computed(() => (props.revealable && revealed.value ? 'text' : props.type))
const errorId = computed(() => `${props.id}-error`)
const hintId = computed(() => `${props.id}-hint`)
// The error replaces the hint, and screen readers read it with the field.
const ariaDescribedBy = computed(
  () =>
    [props.error ? errorId.value : props.hint ? hintId.value : undefined, props.describedBy]
      .filter(Boolean)
      .join(' ') || undefined,
)
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <label :for="id" class="text-sm font-medium">{{ label }}</label>
    <div class="relative">
      <input
        :id="id"
        v-model="model"
        :type="inputType"
        :autocomplete="autocomplete"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="ariaDescribedBy"
        :class="[
          'h-11 w-full rounded-lg bg-surface px-3 text-[15px] text-ink hover:border-muted',
          // The focus ring turns red too, so an invalid field never looks fine.
          error
            ? 'border-[1.5px] border-danger focus-visible:outline-danger'
            : 'border border-line-strong',
          revealable && 'pr-12',
        ]"
      />
      <button
        v-if="revealable"
        type="button"
        class="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted hover:text-ink"
        aria-label="Mostrar contraseña"
        :aria-pressed="revealed"
        @click="revealed = !revealed"
      >
        <svg
          class="size-4.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          <path v-if="revealed" d="M4 4l16 16" />
        </svg>
      </button>
    </div>
    <p v-if="error" :id="errorId" class="animate-slide-down text-[13px] text-danger">{{ error }}</p>
    <p v-else-if="hint" :id="hintId" class="text-[13px] text-muted">{{ hint }}</p>
  </div>
</template>
