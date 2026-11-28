<script setup lang="ts">
import { computed, watch } from 'vue'

import { useForm } from '@/shared/forms/use-form'
import AppButton from '@/shared/ui/AppButton.vue'

import type { HistoryQuery } from '../history-query'
import { defaultRange } from '../history-range'
import { validateHistoryFilters, type HistoryFilters } from '../validation'
import DateRangePicker from './DateRangePicker.vue'
import UserPicker from './UserPicker.vue'

const props = defineProps<{
  /** What the page shows now. */
  query: HistoryQuery
  /** Admins may read another user's history. */
  canChooseUser: boolean
  today: string
}>()
const emit = defineEmits<{ search: [filters: HistoryFilters] }>()

const fromQuery = (query: HistoryQuery): HistoryFilters => ({
  startDate: query.startDate,
  endDate: query.endDate,
  userId: query.userId,
})

const form = useForm<HistoryFilters>(fromQuery(props.query), validateHistoryFilters)
/** Both dates are picked in one field. */
const fieldIds: Record<keyof HistoryFilters, string> = {
  startDate: 'history-range',
  endDate: 'history-range',
  userId: 'history-user',
}
const rangeError = computed(() => form.errors.value.startDate ?? form.errors.value.endDate)

// Back/forward changes the query: the fields follow it.
watch(
  () => props.query,
  (query) => form.reset(fromQuery(query)),
)

/** The filters the page opens with: the last 7 days of one's own history. */
const defaults = computed<HistoryFilters>(() => ({ ...defaultRange(props.today), userId: '' }))
const isDefault = computed(() =>
  [props.query, form.values].every(
    (filters) =>
      filters.startDate === defaults.value.startDate &&
      filters.endDate === defaults.value.endDate &&
      !filters.userId.trim(),
  ),
)

/** Back to the opening filters, searched right away. */
function clearFilters() {
  form.reset(defaults.value)
  emit('search', defaults.value)
}

async function submit() {
  if (!form.validateAll()) {
    await form.focusFirstInvalid(fieldIds)
    return
  }
  emit('search', { ...form.values, userId: form.values.userId.trim() })
}
</script>

<template>
  <form
    aria-label="Filtros"
    novalidate
    class="card relative z-10 flex animate-rise flex-col gap-4 p-4 sm:flex-row sm:flex-wrap sm:items-start sm:px-5 sm:py-4.5"
    @submit.prevent="submit"
  >
    <div class="flex flex-col gap-1.5 sm:w-80">
      <label for="history-range" class="text-sm font-medium">Fechas</label>
      <!-- Applying a range searches right away, like the button. -->
      <DateRangePicker
        id="history-range"
        v-model:start-date="form.values.startDate"
        v-model:end-date="form.values.endDate"
        :max="today"
        :error="rangeError"
        @apply="submit"
      />
    </div>

    <UserPicker
      v-if="canChooseUser"
      :id="fieldIds.userId"
      v-model="form.values.userId"
      class="sm:min-w-64 sm:flex-1"
      label="Usuario (opcional)"
      hint="Vacío: ves tu propio historial."
      :error="form.errors.value.userId"
    />

    <div class="flex gap-2 sm:mt-6.5">
      <AppButton type="submit" class="flex-1 sm:flex-none">Consultar</AppButton>
      <AppButton variant="ghost" :disabled="isDefault" @click="clearFilters">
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
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
        </svg>
        Limpiar filtros
      </AppButton>
    </div>
  </form>
</template>
