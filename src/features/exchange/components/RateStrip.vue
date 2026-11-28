<script setup lang="ts">
import { computed } from 'vue'

import { formatElapsed, formatRate } from '@/shared/format'
import { useNow } from '@/shared/time/use-now'
import AlertMessage from '@/shared/ui/AlertMessage.vue'
import AppButton from '@/shared/ui/AppButton.vue'
import type { FormAlert } from '@/shared/ui/alert'

import type { ExchangeRateDto } from '../api/exchange-api'

/**
 * The rate in one compact band, for phones: the form stays at the top of the
 * screen instead of below a full card. Same states as RateCard.
 */
const props = defineProps<{
  rate: ExchangeRateDto | null
  loading: boolean
  problem: FormAlert | null
  refreshFailed: boolean
  applied?: 'buy' | 'sell' | null
}>()

const emit = defineEmits<{ retry: [] }>()

const now = useNow()

const prices = computed(() =>
  props.rate
    ? ([
        { side: 'buy', label: 'Compra', value: props.rate.compra },
        { side: 'sell', label: 'Venta', value: props.rate.venta },
      ] as const)
    : [],
)
</script>

<template>
  <section
    aria-labelledby="rate-strip-title"
    class="card flex animate-rise flex-col gap-2 px-4 py-3"
  >
    <div class="flex items-center justify-between gap-3">
      <h2 id="rate-strip-title" class="text-[13px] font-semibold">Tipo de cambio SUNAT</h2>
      <span
        v-if="rate"
        class="flex items-center gap-1.5 text-xs"
        :class="refreshFailed ? 'text-warning-ink' : 'text-brand-ink'"
      >
        <span
          class="inline-flex size-2 rounded-full"
          :class="refreshFailed ? 'bg-warning-ink' : 'bg-brand'"
          aria-hidden="true"
        />
        {{ refreshFailed ? 'Sin actualizar' : 'En vivo' }}
      </span>
    </div>

    <dl v-if="rate" class="grid grid-cols-2 gap-2">
      <div
        v-for="price in prices"
        :key="price.side"
        :data-applied="applied === price.side || undefined"
        class="flex items-baseline justify-between gap-2 rounded-md px-3 py-2 transition-colors duration-200"
        :class="applied === price.side ? 'bg-brand-soft' : 'bg-canvas dark:bg-surface-muted'"
      >
        <dt class="text-xs text-muted">
          {{ price.label }}
          <span v-if="applied === price.side" class="sr-only">(se aplica)</span>
        </dt>
        <dd
          :key="price.value"
          class="-mx-1 animate-flash rounded px-1 text-lg font-semibold tabular-nums"
        >
          {{ formatRate(price.value) }}
        </dd>
      </div>
    </dl>

    <div v-else-if="loading" aria-busy="true">
      <span class="sr-only">Cargando el tipo de cambio…</span>
      <div class="skeleton h-11 rounded-md" aria-hidden="true" />
    </div>

    <template v-else-if="problem">
      <AlertMessage :tone="problem.tone">{{ problem.message }}</AlertMessage>
      <AppButton variant="secondary" class="self-start" @click="emit('retry')">
        Reintentar
      </AppButton>
    </template>

    <p v-if="rate" class="text-xs text-muted">
      Actualizado {{ formatElapsed(rate.actualizadoEn, now) }}
      <span v-if="refreshFailed" class="text-warning-ink">
        · no se pudo actualizar, es el último conocido
      </span>
    </p>
  </section>
</template>
