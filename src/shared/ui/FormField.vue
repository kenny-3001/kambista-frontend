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
    /** A small icon at the start of the field. */
    icon?: 'user' | 'mail' | 'lock'
    /**
     * The label sits inside the field, like a placeholder, and moves up to
     * its top edge when the field gets the focus or has a value.
     */
    floating?: boolean
    /** Spaces are ignored: typed or pasted, they never reach the field. */
    noSpaces?: boolean
  }>(),
  {
    type: 'text',
    autocomplete: undefined,
    error: undefined,
    hint: undefined,
    revealable: false,
    describedBy: undefined,
    icon: undefined,
    floating: false,
    noSpaces: false,
  },
)

const revealed = ref(false)

function onInput(event: Event) {
  const input = event.target as HTMLInputElement
  if (!props.noSpaces || !/\s/.test(input.value)) {
    model.value = input.value
    return
  }
  // Drop the spaces and keep the cursor where it was, minus the ones before it.
  const caret = input.selectionStart ?? input.value.length
  const removedBefore = (input.value.slice(0, caret).match(/\s/g) ?? []).length
  const clean = input.value.replace(/\s/g, '')
  input.value = clean
  model.value = clean
  // Fields of type email do not support moving the cursor.
  try {
    input.setSelectionRange(caret - removedBefore, caret - removedBefore)
  } catch {
    // Nothing to restore.
  }
}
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
    <label v-if="!floating" :for="id" class="text-sm font-medium">{{ label }}</label>
    <div class="group/field relative">
      <svg
        v-if="icon"
        :class="[
          'pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted transition-colors duration-200',
          floating && (error ? 'text-danger' : 'group-focus-within/field:text-brand'),
        ]"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        :data-icon="icon"
      >
        <template v-if="icon === 'mail'">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3.5 7l8.5 6 8.5-6" />
        </template>
        <template v-else-if="icon === 'lock'">
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
        </template>
        <template v-else>
          <circle cx="12" cy="8" r="4" />
          <path d="M4.5 21a7.5 7.5 0 0 1 15 0" />
        </template>
      </svg>
      <input
        :id="id"
        :value="model"
        :type="inputType"
        :autocomplete="autocomplete"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="ariaDescribedBy"
        :placeholder="floating ? ' ' : undefined"
        :class="[
          'peer w-full px-3 text-[15px] text-ink',
          floating
            ? [
                // Filled field: a soft grey box without borders; with the
                // focus it takes a light brand tint (never the white of the
                // card, so it stays visible while typing), a shadow and a
                // line in the brand color, which is also its focus indicator.
                'field-filled h-14 rounded-xl border-b-2 bg-canvas pt-5 pb-1 transition-[background-color,box-shadow,border-color] duration-200 focus:bg-brand-soft/60 focus:shadow-md focus-visible:outline-none dark:bg-surface-muted dark:focus:bg-brand-soft/60',
                error
                  ? 'border-danger'
                  : 'border-transparent hover:not-focus:bg-line/60 focus:border-brand dark:hover:not-focus:bg-line',
              ]
            : [
                // Same filled look, smaller and with the label above.
                'h-11 rounded-lg border-b-2 bg-canvas transition-[background-color,border-color] duration-200 dark:bg-surface-muted',
                error
                  ? 'border-danger focus:bg-brand-soft/60 focus-visible:outline-none dark:focus:bg-brand-soft/60'
                  : 'border-transparent hover:not-focus:bg-line/60 focus:border-brand focus:bg-brand-soft/60 focus-visible:outline-none dark:hover:not-focus:bg-line dark:focus:bg-brand-soft/60',
              ],
          revealable && 'pr-12',
          icon && (floating ? 'pl-11' : 'pl-10'),
        ]"
        @input="onInput"
      />
      <!--
        After the input, so it can follow it: centered while the field is
        empty, small at the top once it has the focus or a value.
      -->
      <label
        v-if="floating"
        :for="id"
        :class="[
          'pointer-events-none absolute top-1/2 -translate-y-1/2 text-[15px] text-muted transition-all duration-150',
          'peer-focus:top-2.5 peer-focus:translate-y-0 peer-focus:text-xs peer-focus:font-medium',
          'peer-[:not(:placeholder-shown)]:top-2.5 peer-[:not(:placeholder-shown)]:translate-y-0 peer-[:not(:placeholder-shown)]:text-xs peer-[:not(:placeholder-shown)]:font-medium',
          error ? 'text-danger' : 'peer-focus:text-brand-ink',
          icon ? 'left-11' : 'left-3',
        ]"
        >{{ label }}</label
      >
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
