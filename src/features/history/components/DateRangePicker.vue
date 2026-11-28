<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { formatCalendarDate } from '@/shared/format'
import AppButton from '@/shared/ui/AppButton.vue'

import {
  addDays,
  addMonths,
  dayLabel,
  daysInRange,
  isCalendarDate,
  monthGrid,
  monthOf,
  monthTitle,
} from '../history-range'

/**
 * A date range picker drawn by the app: a field that opens a calendar where
 * the first click picks the start and the second the end. Days after `max`
 * (today) cannot be chosen. Keyboard: arrows move by day and week, Page Up
 * and Page Down by month, Enter picks, Escape closes.
 */
const startDate = defineModel<string>('startDate', { required: true })
const endDate = defineModel<string>('endDate', { required: true })

const props = defineProps<{
  /** Id of the field, so a <label for> names it. */
  id: string
  /** Last day that can be picked (YYYY-MM-DD). */
  max: string
  error?: string
}>()

/** After "Aplicar": the parent searches right away. */
const emit = defineEmits<{ apply: [] }>()

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const WEEKDAY_NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const dialog = ref<HTMLElement | null>(null)

/** What is being picked, applied only with "Aplicar". */
const draftStart = ref('')
const draftEnd = ref('')
/** The day under the pointer while the end is still to be picked. */
const hovered = ref('')
/** The day that takes the keyboard focus. */
const focused = ref('')
/** The month shown last (on the right on wide screens). */
const anchor = ref('')

// Two months side by side where there is room, one on phones.
const wide = ref(true)
let media: MediaQueryList | undefined
const onMedia = () => (wide.value = media?.matches ?? true)
onMounted(() => {
  media = window.matchMedia?.('(min-width: 640px)')
  onMedia()
  media?.addEventListener?.('change', onMedia)
})
onBeforeUnmount(() => media?.removeEventListener?.('change', onMedia))

const months = computed(() =>
  wide.value ? [addMonths(anchor.value, -1), anchor.value] : [anchor.value],
)
const canGoForward = computed(() => anchor.value < monthOf(props.max))

const dialogId = computed(() => `${props.id}-calendar`)
const errorId = computed(() => `${props.id}-error`)

const shownRange = computed(() =>
  isCalendarDate(startDate.value) && isCalendarDate(endDate.value)
    ? `${formatCalendarDate(startDate.value)} – ${formatCalendarDate(endDate.value)}`
    : 'Elige las fechas',
)

/** The range drawn on the calendar: the chosen one, or the one being picked. */
const drawn = computed(() => {
  const start = draftStart.value
  const end = draftEnd.value || (hovered.value && hovered.value >= start ? hovered.value : '')
  return { start, end: end || start }
})

const summary = computed(() => {
  if (!draftStart.value) return 'Elige el día de inicio'
  if (!draftEnd.value)
    return `Desde el ${formatCalendarDate(draftStart.value)} · elige el día final`
  const days = daysInRange(draftStart.value, draftEnd.value)
  return `Del ${formatCalendarDate(draftStart.value)} al ${formatCalendarDate(draftEnd.value)} · ${days} ${days === 1 ? 'día' : 'días'}`
})

function isDisabled(date: string): boolean {
  return date > props.max
}

function dayState(date: string) {
  const { start, end } = drawn.value
  const edge = date === start || date === end
  return {
    edge: Boolean(start) && edge,
    inside: Boolean(start) && date > start && date < end,
    today: date === props.max,
  }
}

async function openCalendar() {
  const start = isCalendarDate(startDate.value) ? startDate.value : props.max
  const end = isCalendarDate(endDate.value) ? endDate.value : props.max
  draftStart.value = start
  draftEnd.value = end
  hovered.value = ''
  focused.value = end
  anchor.value = monthOf(end)
  open.value = true
  await nextTick()
  void focusDay()
}

function close({ refocus }: { refocus: boolean }) {
  open.value = false
  if (refocus) trigger.value?.focus()
}

function pick(date: string) {
  if (isDisabled(date)) return
  focused.value = date
  // First click, or a new range after a complete one: this is the start.
  if (!draftStart.value || draftEnd.value || date < draftStart.value) {
    draftStart.value = date
    draftEnd.value = ''
    return
  }
  draftEnd.value = date
}

function apply() {
  if (!draftStart.value || !draftEnd.value) return
  startDate.value = draftStart.value
  endDate.value = draftEnd.value
  close({ refocus: true })
  emit('apply')
}

function showMonth(step: number) {
  anchor.value = addMonths(anchor.value, step)
  // The keyboard focus moves along, so Tab always reaches a shown day.
  if (!months.value.includes(monthOf(focused.value))) {
    const day = sameDayIn(anchor.value, focused.value)
    focused.value = day > props.max ? props.max : day
  }
}

/** Keeps the focused day on screen, moving the months when it leaves them. */
function reveal(date: string) {
  const month = monthOf(date)
  if (!months.value.includes(month)) {
    anchor.value = month < months.value[0]! ? (wide.value ? addMonths(month, 1) : month) : month
  }
}

async function focusDay() {
  await nextTick()
  dialog.value?.querySelector<HTMLButtonElement>(`[data-date="${focused.value}"]`)?.focus()
}

/** The same day number in another month, or its last day (31 → 30). */
function sameDayIn(month: string, date: string): string {
  const lastDay = monthGrid(month).filter(Boolean).length
  const day = Math.min(Number(date.slice(8)), lastDay)
  return `${month}-${String(day).padStart(2, '0')}`
}

function onDayKeydown(event: KeyboardEvent, date: string) {
  const steps: Record<string, () => string> = {
    ArrowLeft: () => addDays(date, -1),
    ArrowRight: () => addDays(date, 1),
    ArrowUp: () => addDays(date, -7),
    ArrowDown: () => addDays(date, 7),
    PageUp: () => sameDayIn(addMonths(monthOf(date), -1), date),
    PageDown: () => sameDayIn(addMonths(monthOf(date), 1), date),
  }
  const step = steps[event.key]
  if (!step) return
  event.preventDefault()
  let next = step()
  if (next > props.max) next = props.max
  focused.value = next
  reveal(next)
  void focusDay()
}

function onDialogKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    close({ refocus: true })
  }
}

// A click or Tab outside the picker closes it without changes.
function onFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (open.value && next && !root.value?.contains(next)) open.value = false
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
  <div ref="root" class="relative" @focusout="onFocusOut">
    <button
      :id="id"
      ref="trigger"
      type="button"
      aria-haspopup="dialog"
      :aria-expanded="open"
      :aria-controls="open ? dialogId : undefined"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="error ? errorId : undefined"
      :class="[
        'flex h-11 w-full items-center gap-2.5 rounded-lg border-b-2 bg-canvas px-3 text-left text-[15px] text-ink tabular-nums transition-[background-color,border-color] duration-200 focus-visible:outline-none dark:bg-surface-muted',
        error
          ? 'border-danger focus:bg-brand-soft/60 dark:focus:bg-brand-soft/60'
          : open
            ? 'border-brand bg-brand-soft/60 dark:bg-brand-soft/60'
            : 'border-transparent hover:not-focus:bg-line/60 focus:border-brand focus:bg-brand-soft/60 dark:hover:not-focus:bg-line dark:focus:bg-brand-soft/60',
      ]"
      @click="open ? close({ refocus: false }) : openCalendar()"
    >
      <svg
        class="size-4.5 flex-none text-muted"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M3 10h18M8 3v4M16 3v4" />
      </svg>
      <span class="flex-1 truncate">{{ shownRange }}</span>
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

    <p v-if="error" :id="errorId" class="mt-1.5 animate-slide-down text-[13px] text-danger">
      {{ error }}
    </p>

    <div
      v-if="open"
      :id="dialogId"
      ref="dialog"
      role="dialog"
      aria-label="Elegir rango de fechas"
      class="absolute top-full left-0 z-30 mt-2 w-[min(20rem,calc(100vw-2rem))] origin-top animate-slide-down rounded-2xl bg-surface p-4 shadow-(--elevation-lift) sm:w-[38rem]"
      @keydown="onDialogKeydown"
    >
      <div class="flex flex-col gap-6 sm:flex-row">
        <section
          v-for="(month, index) in months"
          :key="month"
          class="flex-1"
          :aria-label="monthTitle(month)"
        >
          <div class="mb-3 flex h-9 items-center justify-between">
            <button
              v-if="index === 0"
              type="button"
              class="flex size-9 items-center justify-center rounded-full bg-brand-soft text-brand-ink transition-colors duration-200 hover:bg-brand/20"
              aria-label="Mes anterior"
              @click="showMonth(-1)"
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
            </button>
            <span v-else class="size-9" aria-hidden="true" />
            <h2 class="text-sm font-semibold">{{ monthTitle(month) }}</h2>
            <button
              v-if="index === months.length - 1"
              type="button"
              class="flex size-9 items-center justify-center rounded-full bg-brand-soft text-brand-ink transition-colors duration-200 hover:bg-brand/20 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-brand-soft"
              aria-label="Mes siguiente"
              :disabled="!canGoForward"
              @click="showMonth(1)"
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
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
            <span v-else class="size-9" aria-hidden="true" />
          </div>

          <div class="grid grid-cols-7 gap-y-1 text-center" @mouseleave="hovered = ''">
            <abbr
              v-for="(weekday, dayIndex) in WEEKDAYS"
              :key="dayIndex"
              :title="WEEKDAY_NAMES[dayIndex]"
              class="pb-1 text-xs font-medium text-muted no-underline"
              >{{ weekday }}</abbr
            >
            <template v-for="(date, cell) in monthGrid(month)" :key="date ?? `blank-${cell}`">
              <span v-if="!date" aria-hidden="true" />
              <div
                v-else
                :class="[
                  'flex justify-center',
                  dayState(date).inside && 'bg-brand-soft',
                  dayState(date).edge &&
                    drawn.start !== drawn.end &&
                    (date === drawn.start
                      ? 'rounded-l-full bg-brand-soft'
                      : 'rounded-r-full bg-brand-soft'),
                ]"
              >
                <button
                  type="button"
                  :data-date="date"
                  :tabindex="date === focused ? 0 : -1"
                  :disabled="isDisabled(date)"
                  :aria-label="dayLabel(date)"
                  :aria-pressed="dayState(date).edge"
                  :aria-current="dayState(date).today ? 'date' : undefined"
                  :class="[
                    'relative flex size-9 items-center justify-center rounded-full text-sm tabular-nums transition-colors duration-150 disabled:cursor-not-allowed disabled:text-muted/40',
                    dayState(date).edge
                      ? 'bg-brand font-semibold text-on-brand'
                      : dayState(date).inside
                        ? 'text-brand-ink hover:bg-brand/20'
                        : 'text-ink hover:not-disabled:bg-canvas dark:hover:not-disabled:bg-surface-muted',
                    dayState(date).today &&
                      'after:absolute after:bottom-1 after:size-1 after:rounded-full after:bg-current',
                  ]"
                  @click="pick(date)"
                  @mouseenter="hovered = date"
                  @focus="focused = date"
                  @keydown="onDayKeydown($event, date)"
                >
                  {{ Number(date.slice(8)) }}
                </button>
              </div>
            </template>
          </div>
        </section>
      </div>

      <div
        class="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <p class="text-[13px] text-muted tabular-nums" aria-live="polite">{{ summary }}</p>
        <div class="flex gap-2">
          <AppButton
            variant="secondary"
            class="h-10 flex-1 sm:flex-none"
            @click="close({ refocus: true })"
          >
            Cancelar
          </AppButton>
          <AppButton class="h-10 flex-1 sm:flex-none" :disabled="!draftEnd" @click="apply">
            Aplicar
          </AppButton>
        </div>
      </div>
    </div>
  </div>
</template>
