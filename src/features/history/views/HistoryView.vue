<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { useSessionStore } from '@/features/auth/stores/session'
import { formatCalendarDate } from '@/shared/format'
import AlertMessage from '@/shared/ui/AlertMessage.vue'
import AppButton from '@/shared/ui/AppButton.vue'

import HistoryFilters from '../components/HistoryFilters.vue'
import HistoryPagination from '../components/HistoryPagination.vue'
import HistoryTable from '../components/HistoryTable.vue'
import { HISTORY_PAGE_SIZE, useHistory } from '../composables/use-history'
import { knownUser } from '../known-users'
import {
  historyQueryKey,
  readHistoryQuery,
  toRouteQuery,
  type HistoryQuery,
} from '../history-query'
import { peruToday } from '../history-range'
import { pageCount, pageSummary } from '../pagination'
import type { HistoryFilters as Filters } from '../validation'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()

const today = computed(() => {
  // Read again on every navigation, so a page left open overnight moves on.
  void route.fullPath
  return peruToday()
})
const query = computed(() =>
  readHistoryQuery(route.query, { today: today.value, canChooseUser: session.isAdmin }),
)
const { items, total, loading, problem, reload } = useHistory(() => query.value)

function show(next: HistoryQuery, how: 'push' | 'replace' = 'push') {
  void router[how]({ query: toRouteQuery(next) })
}

// The URL always states what is shown: fill in the default range, drop what
// does not apply. Same key means the same request, so nothing is reloaded.
watch(
  query,
  (current) => {
    const wanted = toRouteQuery(current)
    const same =
      Object.keys(route.query).length === Object.keys(wanted).length &&
      Object.entries(wanted).every(([key, value]) => route.query[key] === value)
    if (!same) show(current, 'replace')
  },
  { immediate: true },
)

/** A page past the end (an old link, fewer results now): nothing to show there. */
const pastTheEnd = computed(
  () => !problem.value && items.value.length === 0 && query.value.page > 1,
)

// Such a page moves to the last one with results, or to the first.
watch(loading, (isLoading) => {
  if (!isLoading && pastTheEnd.value) {
    const lastPage = Math.max(1, Math.ceil(total.value / HISTORY_PAGE_SIZE))
    show({ ...query.value, page: lastPage }, 'replace')
  }
})

function search(filters: Filters) {
  const next = { ...filters, page: 1 }
  // Asking again for the same thing refreshes it.
  if (historyQueryKey(next) === historyQueryKey(query.value)) {
    void reload()
  } else {
    show(next)
  }
}

/**
 * What screen readers hear once a search, page or retry is answered: one
 * message for every outcome (errors announce themselves).
 */
const announcement = computed(() => {
  if (loading.value || problem.value || pastTheEnd.value) return ''
  return items.value.length > 0
    ? pageSummary(query.value.page, total.value, HISTORY_PAGE_SIZE)
    : 'No hay operaciones en este rango'
})

/** The person being viewed: name and email once picked, else just the code. */
const viewedUser = computed(() => knownUser(query.value.userId))
const viewedLabel = computed(() => viewedUser.value?.nombre ?? query.value.userId)

const range = computed(
  () => `${formatCalendarDate(query.value.startDate)} y ${formatCalendarDate(query.value.endDate)}`,
)

/** Header of the results: whose they are, how many, and the range. */
const rangeLabel = computed(
  () => `${formatCalendarDate(query.value.startDate)} – ${formatCalendarDate(query.value.endDate)}`,
)
const countLabel = computed(
  () => `${total.value} ${total.value === 1 ? 'operación' : 'operaciones'}`,
)
const hasPages = computed(() => pageCount(total.value, HISTORY_PAGE_SIZE) > 1)

/** The admin goes back to their own history from another user's. */
function showOwn() {
  show({ ...query.value, userId: '', page: 1 })
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="flex flex-col gap-1.5">
      <h1 class="text-2xl font-bold tracking-tight sm:text-[28px]">Historial</h1>
      <p class="text-muted">
        Operaciones del rango elegido, de la más reciente a la más antigua. Fechas en hora de Perú.
      </p>
    </div>

    <HistoryFilters
      :query="query"
      :can-choose-user="session.isAdmin"
      :today="today"
      @search="search"
    />

    <p class="sr-only" aria-live="polite">{{ announcement }}</p>

    <section
      aria-labelledby="history-results-title"
      :aria-busy="loading"
      class="card animate-rise overflow-hidden [animation-delay:90ms]"
    >
      <h2 id="history-results-title" class="sr-only">
        {{ query.userId ? `Operaciones del usuario ${viewedLabel}` : 'Operaciones' }}
      </h2>
      <div
        v-if="!problem"
        data-results-header
        class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line bg-surface-muted px-4 py-2.5 text-[13px] lg:px-5"
      >
        <p v-if="query.userId" class="min-w-0 text-muted">
          Historial de
          <span class="font-medium break-all text-ink">{{ viewedLabel }}</span>
          <span v-if="viewedUser" class="break-all"> · {{ viewedUser.email }}</span>
        </p>
        <p v-else class="text-muted">Tus operaciones</p>
        <p class="flex flex-wrap gap-x-1.5 text-muted tabular-nums">
          <template v-if="items.length > 0">
            <span class="font-semibold text-ink">{{ countLabel }}</span>
            <span aria-hidden="true">·</span>
          </template>
          <span>{{ rangeLabel }}</span>
        </p>
      </div>

      <div v-if="problem" class="flex flex-col items-start gap-3 p-4 sm:p-5">
        <AlertMessage :tone="problem.tone" class="self-stretch">{{ problem.message }}</AlertMessage>
        <AppButton variant="secondary" :loading="loading" @click="reload">Reintentar</AppButton>
      </div>

      <div
        v-else-if="items.length === 0 && (loading || pastTheEnd)"
        role="status"
        class="flex flex-col gap-3 p-4 lg:p-5"
      >
        <span class="sr-only">Cargando operaciones…</span>
        <div v-for="row in 5" :key="row" class="skeleton h-5 rounded" aria-hidden="true" />
      </div>

      <div
        v-else-if="items.length === 0"
        class="flex animate-fade flex-col items-center gap-2 px-4 py-12 text-center"
      >
        <p class="font-semibold">No hay operaciones en este rango</p>
        <template v-if="query.userId">
          <p class="max-w-md text-sm text-muted">
            {{ viewedUser?.nombre ?? 'Este usuario' }} no tiene operaciones entre el {{ range }}.
            Prueba con otras fechas.
          </p>
          <button
            type="button"
            class="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-brand hover:text-brand-hover"
            @click="showOwn"
          >
            Ver mi historial
          </button>
        </template>
        <template v-else>
          <p class="max-w-md text-sm text-muted">
            No registraste cambios entre el {{ range }}. Prueba con otras fechas.
          </p>
          <RouterLink
            to="/cambiar"
            class="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-brand hover:text-brand-hover"
          >
            Hacer un cambio
          </RouterLink>
        </template>
      </div>

      <template v-else>
        <!-- While another page loads, the current one stays, dimmed. -->
        <HistoryTable :items="items" :class="loading && 'opacity-60'" />
        <!-- A single page needs no navigation: the header already counts it. -->
        <HistoryPagination
          v-if="hasPages"
          :page="query.page"
          :total="total"
          :page-size="HISTORY_PAGE_SIZE"
          @change="show({ ...query, page: $event })"
        />
      </template>
    </section>
  </div>
</template>
