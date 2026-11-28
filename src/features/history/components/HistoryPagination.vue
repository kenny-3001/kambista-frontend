<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'

import { pageCount, pageNumbers, rangeShown } from '../pagination'

const props = defineProps<{ page: number; total: number; pageSize: number }>()
const emit = defineEmits<{ change: [page: number] }>()

const nav = ref<HTMLElement | null>(null)
let used: 'previous' | 'next' | null = null

function go(target: number, direction: 'previous' | 'next' | null = null) {
  used = direction
  emit('change', target)
}

// Reaching the first or last page disables the button just used, which would
// drop the keyboard focus: it moves to the other one instead.
watch(
  () => props.page,
  async () => {
    const direction = used
    used = null
    await nextTick()
    const previous = nav.value?.querySelector<HTMLButtonElement>('[data-step="previous"]')
    const next = nav.value?.querySelector<HTMLButtonElement>('[data-step="next"]')
    if (direction === 'next' && next?.disabled) previous?.focus()
    if (direction === 'previous' && previous?.disabled) next?.focus()
  },
)

const pages = computed(() => pageCount(props.total, props.pageSize))
const numbers = computed(() => pageNumbers(props.page, pages.value))
const summary = computed(() => rangeShown(props.page, props.total, props.pageSize))

const STEP =
  'flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-brand-ink transition-colors duration-200 hover:not-disabled:bg-brand-soft disabled:cursor-not-allowed disabled:text-disabled-ink sm:h-9'
</script>

<template>
  <div
    class="flex flex-col gap-3 border-t border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between lg:px-5"
  >
    <!-- The page announces it (HistoryView), together with the other outcomes. -->
    <p class="text-[13px] text-muted tabular-nums">
      {{ summary }} <span>· {{ pageSize }} por página</span>
    </p>
    <nav
      ref="nav"
      aria-label="Paginación"
      class="flex items-center justify-between gap-1 sm:justify-end"
    >
      <button
        type="button"
        data-step="previous"
        :class="STEP"
        :disabled="page <= 1"
        @click="go(page - 1, 'previous')"
      >
        <svg
          class="size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M15 18l-6-6 6-6" />
        </svg>
        Anterior
      </button>

      <ol class="flex items-center gap-1">
        <li v-for="(number, index) in numbers" :key="number ?? `gap-${index}`">
          <span v-if="number === null" class="px-1.5 text-sm text-muted" aria-hidden="true">…</span>
          <button
            v-else
            type="button"
            :aria-current="number === page ? 'page' : undefined"
            :aria-label="`Página ${number}`"
            :class="[
              'flex size-10 items-center justify-center rounded-lg text-sm font-semibold tabular-nums transition-colors duration-200 sm:size-9',
              number === page
                ? 'bg-brand text-on-brand shadow-sm'
                : 'text-ink hover:bg-brand-soft hover:text-brand-ink',
            ]"
            @click="number !== page && go(number)"
          >
            {{ number }}
          </button>
        </li>
      </ol>

      <button
        type="button"
        data-step="next"
        :class="STEP"
        :disabled="page >= pages"
        @click="go(page + 1, 'next')"
      >
        Siguiente
        <svg
          class="size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M9 18l6-6-6-6" />
        </svg>
      </button>
    </nav>
  </div>
</template>
