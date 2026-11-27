<script setup lang="ts">
import { computed } from 'vue'

import { formatCalendarDate, formatElapsed, formatRate } from '@/shared/format'
import { useNow } from '@/shared/time/use-now'
import AlertMessage from '@/shared/ui/AlertMessage.vue'
import AppButton from '@/shared/ui/AppButton.vue'
import type { FormAlert } from '@/shared/ui/alert'

import type { ExchangeRateDto } from '../api/exchange-api'

const props = defineProps<{
  rate: ExchangeRateDto | null
  loading: boolean
  problem: FormAlert | null
  refreshFailed: boolean
  /** The price the operation being typed uses, highlighted. */
  applied?: 'buy' | 'sell' | null
}>()

const emit = defineEmits<{ retry: [] }>()

// Keeps "actualizado hace…" current, second by second, between refreshes.
const now = useNow()

const prices = computed(() =>
  props.rate
    ? ([
        { side: 'buy', label: 'Compra', value: props.rate.compra, use: 'Para PEN → USD' },
        { side: 'sell', label: 'Venta', value: props.rate.venta, use: 'Para USD → PEN' },
      ] as const)
    : [],
)
</script>

<template>
  <section
    aria-labelledby="rate-title"
    class="card flex animate-rise flex-col gap-4 p-5 [animation-delay:80ms] sm:p-6"
  >
    <div class="flex items-center justify-between gap-3">
      <h2 id="rate-title" class="text-base font-semibold">Tipo de cambio SUNAT</h2>
      <span
        v-if="rate"
        class="flex items-center gap-1.5 text-xs"
        :class="refreshFailed ? 'text-warning-ink' : 'text-brand-ink'"
      >
        <span class="relative flex size-2" aria-hidden="true">
          <span
            v-if="!refreshFailed"
            class="absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-60"
          />
          <span
            class="relative inline-flex size-2 rounded-full"
            :class="refreshFailed ? 'bg-warning-ink' : 'bg-brand'"
          />
        </span>
        {{ refreshFailed ? 'Sin actualizar' : 'En vivo' }}
      </span>
    </div>

    <div v-if="rate" class="grid grid-cols-2 gap-3">
      <div
        v-for="price in prices"
        :key="price.side"
        :data-applied="applied === price.side || undefined"
        class="flex flex-col gap-1 rounded-lg border p-3.5 transition-colors duration-200"
        :class="applied === price.side ? 'border-brand bg-brand-soft' : 'border-line'"
      >
        <span class="flex items-center justify-between gap-2 text-[13px] text-muted">
          {{ price.label }}
          <span v-if="applied === price.side" class="text-xs font-semibold text-brand-ink">
            Se aplica
          </span>
        </span>
        <!-- A new value remounts the span, which replays the highlight. -->
        <span
          :key="price.value"
          class="-mx-1 w-fit animate-flash rounded px-1 text-2xl font-semibold tabular-nums"
          >{{ formatRate(price.value) }}</span
        >
        <span class="text-xs text-muted">{{ price.use }}</span>
      </div>
    </div>

    <div v-else-if="loading" class="grid grid-cols-2 gap-3" aria-busy="true">
      <span class="sr-only">Cargando el tipo de cambio…</span>
      <div v-for="n in 2" :key="n" class="skeleton h-[94px] rounded-lg" aria-hidden="true" />
    </div>

    <template v-else-if="problem">
      <AlertMessage :tone="problem.tone">{{ problem.message }}</AlertMessage>
      <AppButton variant="secondary" class="self-start" @click="emit('retry')">
        Reintentar
      </AppButton>
    </template>

    <p v-if="rate" class="text-[13px] text-muted">
      Fecha SUNAT {{ formatCalendarDate(rate.fecha) }} · actualizado
      {{ formatElapsed(rate.actualizadoEn, now) }}
    </p>
    <p v-if="rate && refreshFailed" class="text-[13px] text-warning-ink">
      No se pudo actualizar; se muestra el último tipo de cambio conocido.
    </p>
  </section>
</template>
