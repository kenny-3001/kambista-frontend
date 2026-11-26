<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'

import AppButton from '@/shared/ui/AppButton.vue'

import { pageCount, pageSummary } from '../pagination'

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

const pages = computed(() => pageCount(props.total, props.pageSize))
const summary = computed(() => pageSummary(props.page, props.total, props.pageSize))
</script>

<template>
  <div
    class="flex flex-col gap-3 border-t border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between lg:px-5"
  >
    <!-- The page announces it (HistoryView), together with the other outcomes. -->
    <p class="text-[13px] text-muted tabular-nums">{{ summary }}</p>
    <nav v-if="pages > 1" ref="nav" aria-label="Paginación" class="flex items-center gap-2">
      <AppButton
        variant="secondary"
        class="flex-1 sm:flex-none"
        :disabled="page <= 1"
        @click="go('previous')"
      >
        Anterior
      </AppButton>
      <span class="px-1.5 text-[13px] whitespace-nowrap text-muted">
        Página {{ page }} de {{ pages }}
      </span>
      <AppButton
        variant="secondary"
        class="flex-1 sm:flex-none"
        :disabled="page >= pages"
        @click="go('next')"
      >
        Siguiente
      </AppButton>
    </nav>
  </div>
</template>
