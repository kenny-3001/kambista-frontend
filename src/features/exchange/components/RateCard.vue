<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

import { formatCalendarDate, formatElapsed, formatRate } from '@/shared/format'
import AlertMessage from '@/shared/ui/AlertMessage.vue'
import AppButton from '@/shared/ui/AppButton.vue'
import type { FormAlert } from '@/shared/ui/alert'

import type { ExchangeRateDto } from '../api/exchange-api'

defineProps<{
  rate: ExchangeRateDto | null
  loading: boolean
  problem: FormAlert | null
  refreshFailed: boolean
}>()

const emit = defineEmits<{ retry: [] }>()

// Keeps "actualizado hace…" current between refreshes.
const now = ref(new Date())
let ticker: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  ticker = setInterval(() => (now.value = new Date()), 5_000)
})
onBeforeUnmount(() => clearInterval(ticker))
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
      <div class="flex flex-col gap-1 rounded-lg border border-line p-3.5 hover:border-brand">
        <span class="text-[13px] text-muted">Compra</span>
        <!-- A new value remounts the span, which replays the highlight. -->
        <span
          :key="rate.compra"
          class="-mx-1 w-fit animate-flash rounded px-1 text-2xl font-semibold tabular-nums"
          >{{ formatRate(rate.compra) }}</span
        >
        <span class="text-xs text-muted">Para PEN → USD</span>
      </div>
      <div class="flex flex-col gap-1 rounded-lg border border-line p-3.5 hover:border-brand">
        <span class="text-[13px] text-muted">Venta</span>
        <span
          :key="rate.venta"
          class="-mx-1 w-fit animate-flash rounded px-1 text-2xl font-semibold tabular-nums"
          >{{ formatRate(rate.venta) }}</span
        >
        <span class="text-xs text-muted">Para USD → PEN</span>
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
