<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'

import AppButton from '@/shared/ui/AppButton.vue'

const props = defineProps<{ page: number; total: number; pageSize: number }>()
const emit = defineEmits<{ change: [page: number] }>()

const nav = ref<HTMLElement | null>(null)
let used: 'previous' | 'next' | null = null

function go(direction: 'previous' | 'next') {
  used = direction
  emit('change', props.page + (direction === 'next' ? 1 : -1))
}

// Reaching the first or last page disables the button just used, which would
// drop the keyboard focus: it moves to the other button instead.
watch(
  () => props.page,
  async () => {
    const direction = used
    used = null
    await nextTick()
    const [previous, next] = nav.value?.querySelectorAll('button') ?? []
    if (direction === 'next' && next?.disabled) previous?.focus()
    if (direction === 'previous' && previous?.disabled) next?.focus()
  },
)

const pageCount = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))

/** "Mostrando 11–20 de 26 operaciones", or just the count on a single page. */
const summary = computed(() => {
  const noun = props.total === 1 ? 'operación' : 'operaciones'
  if (pageCount.value === 1) return `${props.total} ${noun}`
  const from = (props.page - 1) * props.pageSize + 1
  const to = Math.min(props.page * props.pageSize, props.total)
  return `Mostrando ${from}–${to} de ${props.total} ${noun}`
})
</script>

<template>
  <div
    class="flex flex-col gap-3 border-t border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between lg:px-5"
  >
    <!-- Announced after each page change. -->
    <p class="text-[13px] text-muted tabular-nums" aria-live="polite">{{ summary }}</p>
    <nav v-if="pageCount > 1" ref="nav" aria-label="Paginación" class="flex items-center gap-2">
      <AppButton
        variant="secondary"
        class="flex-1 sm:flex-none"
        :disabled="page <= 1"
        @click="go('previous')"
      >
        Anterior
      </AppButton>
      <span class="px-1.5 text-[13px] whitespace-nowrap text-muted">
        Página {{ page }} de {{ pageCount }}
      </span>
      <AppButton
        variant="secondary"
        class="flex-1 sm:flex-none"
        :disabled="page >= pageCount"
        @click="go('next')"
      >
        Siguiente
      </AppButton>
    </nav>
  </div>
</template>
