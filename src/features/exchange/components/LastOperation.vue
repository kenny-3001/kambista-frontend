<script setup lang="ts">
import { RouterLink } from 'vue-router'

import { formatDateTime, formatMoney, formatRate } from '@/shared/format'

import type { TransactionDto } from '../api/exchange-api'

defineProps<{ transaction: TransactionDto }>()
</script>

<template>
  <section
    role="status"
    aria-labelledby="last-operation-title"
    class="card flex animate-pop flex-col gap-3 p-5 sm:p-6"
  >
    <div class="flex items-center gap-2.5">
      <span
        class="flex size-7 animate-pop items-center justify-center rounded-full bg-brand-soft text-brand [animation-delay:200ms]"
        aria-hidden="true"
      >
        <svg
          class="size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      <h2 id="last-operation-title" class="text-base font-semibold">Cambio registrado</h2>
    </div>
    <p class="text-xl font-semibold tabular-nums">
      {{ formatMoney(transaction.monto, transaction.monedaOrigen) }} →
      {{ formatMoney(transaction.montoCambiado, transaction.monedaDestino) }}
    </p>
    <p class="text-[13px] text-muted tabular-nums">
      Tipo de cambio {{ formatRate(transaction.tipoCambio) }} ·
      {{ formatDateTime(transaction.fecha) }}
    </p>
    <RouterLink
      to="/historial"
      class="inline-flex min-h-11 items-center self-start text-sm font-semibold text-brand hover:text-brand-hover"
    >
      Ver historial
    </RouterLink>
  </section>
</template>
