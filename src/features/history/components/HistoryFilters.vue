<script setup lang="ts">
import { watch } from 'vue'

import { useForm } from '@/shared/forms/use-form'
import AppButton from '@/shared/ui/AppButton.vue'
import FormField from '@/shared/ui/FormField.vue'

import { RANGE_SHORTCUTS, type RangeShortcut } from '../history-range'
import type { HistoryQuery } from '../history-query'
import { validateHistoryFilters, type HistoryFilters } from '../validation'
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
const fieldIds: Record<keyof HistoryFilters, string> = {
  startDate: 'history-start',
  endDate: 'history-end',
  userId: 'history-user',
}

// Back/forward and the shortcuts change the query: the fields follow it.
watch(
  () => props.query,
  (query) => form.reset(fromQuery(query)),
)

/** Marks the shortcut whose range is the one on screen. */
function isApplied(shortcut: RangeShortcut): boolean {
  const range = shortcut.range(props.today)
  return range.startDate === props.query.startDate && range.endDate === props.query.endDate
}

async function submit() {
  if (!form.validateAll()) {
    await form.focusFirstInvalid(fieldIds)
    return
  }
  emit('search', { ...form.values, userId: form.values.userId.trim() })
}

function applyShortcut(shortcut: RangeShortcut) {
  Object.assign(form.values, shortcut.range(props.today))
  void submit()
}
</script>

<template>
  <!--
    Wide screens, admin: dates, user and the button on one line, the range
    shortcuts under the dates. Otherwise everything flows in a row and wraps.
  -->
  <form
    aria-label="Filtros"
    novalidate
    :class="[
      'card relative z-10 flex animate-rise flex-col gap-4 p-4 sm:flex-row sm:flex-wrap sm:items-start sm:px-5 sm:py-4.5',
      canChooseUser &&
        'lg:grid lg:grid-cols-[11rem_11rem_minmax(0,1fr)_auto] lg:gap-x-3 lg:gap-y-2.5',
    ]"
    @submit.prevent="submit"
  >
    <div class="grid grid-cols-2 gap-3 sm:contents">
      <FormField
        :id="fieldIds.startDate"
        v-model="form.values.startDate"
        class="sm:w-44 lg:col-start-1 lg:row-start-1 lg:w-auto"
        type="date"
        label="Desde"
        :error="form.errors.value.startDate"
      />
      <FormField
        :id="fieldIds.endDate"
        v-model="form.values.endDate"
        class="sm:w-44 lg:col-start-2 lg:row-start-1 lg:w-auto"
        type="date"
        label="Hasta"
        :error="form.errors.value.endDate"
      />
    </div>

    <!-- Lined up with the fields, below their labels. -->
    <div
      role="group"
      aria-label="Rangos rápidos"
      :class="[
        'flex flex-wrap gap-1.5 sm:mt-6.5 sm:h-11 sm:items-center',
        canChooseUser && 'lg:col-span-2 lg:col-start-1 lg:row-start-2 lg:mt-0 lg:h-auto',
      ]"
    >
      <button
        v-for="shortcut in RANGE_SHORTCUTS"
        :key="shortcut.id"
        type="button"
        :aria-pressed="isApplied(shortcut)"
        class="h-11 rounded-full px-3.5 text-[13px] transition-colors duration-200 sm:h-9 sm:px-3 aria-pressed:bg-brand-soft aria-pressed:font-semibold aria-pressed:text-brand-ink aria-[pressed=false]:bg-canvas aria-[pressed=false]:font-medium aria-[pressed=false]:text-muted aria-[pressed=false]:hover:bg-brand-soft aria-[pressed=false]:hover:text-brand-ink dark:aria-[pressed=false]:bg-surface-muted"
        @click="applyShortcut(shortcut)"
      >
        {{ shortcut.label }}
      </button>
    </div>

    <UserPicker
      v-if="canChooseUser"
      :id="fieldIds.userId"
      v-model="form.values.userId"
      class="sm:min-w-64 sm:flex-1 lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:min-w-0"
      label="Usuario (opcional)"
      hint="Vacío: ves tu propio historial."
      :error="form.errors.value.userId"
    />

    <AppButton
      type="submit"
      :class="['sm:mt-6.5 sm:ml-auto', canChooseUser && 'lg:col-start-4 lg:row-start-1 lg:ml-0']"
    >
      Consultar
    </AppButton>
  </form>
</template>
