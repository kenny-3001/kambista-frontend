<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

import {
  CURRENCIES,
  CURRENCY_NAMES,
  CURRENCY_SYMBOLS,
  type Currency,
} from '@/shared/money/currency'

/**
 * A currency picker drawn by the app instead of the browser's own list:
 * a button that opens a floating list. Keyboard: arrows, Home and End move,
 * Enter or Space choose, Escape closes; a click outside closes too.
 */
const model = defineModel<string>({ required: true })

const props = defineProps<{
  /** Id of the button, so a <label for> names it. */
  id: string
  invalid?: boolean
  describedBy?: string
}>()

const open = ref(false)
const activeIndex = ref(0)
const root = ref<HTMLElement | null>(null)
const button = ref<HTMLButtonElement | null>(null)
const listbox = ref<HTMLElement | null>(null)

const listboxId = computed(() => `${props.id}-listbox`)
const optionId = (index: number) => `${props.id}-option-${index}`
const selected = computed<Currency | null>(() =>
  (CURRENCIES as readonly string[]).includes(model.value) ? (model.value as Currency) : null,
)

async function openList() {
  const index = CURRENCIES.findIndex((currency) => currency === model.value)
  activeIndex.value = index >= 0 ? index : 0
  open.value = true
  await nextTick()
  listbox.value?.focus()
}

function close({ refocus }: { refocus: boolean }) {
  open.value = false
  if (refocus) button.value?.focus()
}

function choose(index: number) {
  const currency = CURRENCIES[index]
  if (currency) model.value = currency
  close({ refocus: true })
}

function onButtonKeydown(event: KeyboardEvent) {
  if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
    event.preventDefault()
    void openList()
  }
}

function onListKeydown(event: KeyboardEvent) {
  const last = CURRENCIES.length - 1
  const moves: Record<string, () => number> = {
    ArrowDown: () => Math.min(activeIndex.value + 1, last),
    ArrowUp: () => Math.max(activeIndex.value - 1, 0),
    Home: () => 0,
    End: () => last,
  }
  const move = moves[event.key]
  if (move) {
    event.preventDefault()
    activeIndex.value = move()
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    choose(activeIndex.value)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    close({ refocus: true })
  } else if (event.key === 'Tab') {
    close({ refocus: false })
  }
}

// Tab out of the picker, or a click anywhere else, closes the list. A blur
// with no target is not enough: Safari does not focus a clicked button, so
// clicking the picker's own button would close the list and reopen it.
function onFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && !root.value?.contains(next)) open.value = false
}
function onPointerDown(event: PointerEvent) {
  if (open.value && !root.value?.contains(event.target as Node)) open.value = false
}
watch(open, (isOpen) => {
  if (isOpen) document.addEventListener('pointerdown', onPointerDown)
  else document.removeEventListener('pointerdown', onPointerDown)
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown))
</script>

<template>
  <div ref="root" class="relative flex flex-none" @focusout="onFocusOut">
    <button
      :id="id"
      ref="button"
      type="button"
      :data-value="model"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="listboxId"
      :aria-invalid="invalid ? 'true' : undefined"
      :aria-describedby="describedBy"
      class="flex h-full w-36 items-center gap-2.5 rounded-r-xl px-3 text-left transition-colors duration-200 hover:bg-line/50 focus-visible:outline-offset-[-2px] sm:w-44 dark:hover:bg-line/60"
      @click="open ? close({ refocus: false }) : openList()"
      @keydown="onButtonKeydown"
    >
      <span
        v-if="selected"
        class="flex size-8 flex-none items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand-ink"
        aria-hidden="true"
        >{{ CURRENCY_SYMBOLS[selected] }}</span
      >
      <span class="flex min-w-0 flex-1 flex-col leading-tight">
        <span class="text-[15px] font-semibold text-ink">{{ selected ?? 'Elegir' }}</span>
        <span v-if="selected" class="hidden truncate text-xs text-muted sm:block">
          {{ CURRENCY_NAMES[selected] }}
        </span>
      </span>
      <svg
        class="size-4 flex-none text-muted transition-transform duration-200"
        :class="open && 'rotate-180'"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>

    <ul
      v-if="open"
      :id="listboxId"
      ref="listbox"
      role="listbox"
      tabindex="-1"
      :aria-labelledby="id"
      :aria-activedescendant="optionId(activeIndex)"
      class="absolute top-full right-0 z-30 mt-2 flex w-60 origin-top animate-slide-down flex-col gap-0.5 rounded-xl bg-surface p-1.5 shadow-(--elevation-lift) focus:outline-none"
      @keydown="onListKeydown"
    >
      <li
        v-for="(currency, index) in CURRENCIES"
        :id="optionId(index)"
        :key="currency"
        role="option"
        :aria-selected="currency === model"
        class="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 transition-colors duration-150"
        :class="
          index === activeIndex ? 'bg-brand-soft' : 'hover:bg-canvas dark:hover:bg-surface-muted'
        "
        @mousedown.prevent
        @mousemove="activeIndex = index"
        @click="choose(index)"
      >
        <span
          class="flex size-8 flex-none items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand-ink"
          :class="index === activeIndex && 'bg-surface'"
          aria-hidden="true"
          >{{ CURRENCY_SYMBOLS[currency] }}</span
        >
        <span class="flex flex-1 flex-col leading-tight">
          <span class="text-sm font-semibold text-ink">{{ currency }}</span>
          <span class="text-xs text-muted">{{ CURRENCY_NAMES[currency] }}</span>
        </span>
        <svg
          v-if="currency === model"
          class="size-4.5 flex-none text-brand"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.4"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </li>
    </ul>
  </div>
</template>
