<script setup lang="ts">
import type { TransactionDto } from '@/features/exchange/api/exchange-api'
import { formatDateTime, formatMoney, formatRate } from '@/shared/format'

defineProps<{ items: TransactionDto[] }>()
</script>

<template>
  <!-- Wide screens: a table. Phones: one card per operation. -->
  <div>
    <div class="hidden overflow-x-auto md:block">
      <table class="w-full text-sm whitespace-nowrap tabular-nums">
        <caption class="sr-only">
          Operaciones, de la más reciente a la más antigua
        </caption>
        <thead>
          <tr class="border-b border-line bg-surface-muted text-left text-muted">
            <th
              v-for="column in ['Fecha', 'Operación']"
              :key="column"
              scope="col"
              class="px-4 py-3 text-xs font-semibold tracking-[0.04em] uppercase lg:px-5"
            >
              {{ column }}
            </th>
            <th
              v-for="column in ['Envía', 'Tipo de cambio', 'Recibe']"
              :key="column"
              scope="col"
              class="px-4 py-3 text-right text-xs font-semibold tracking-[0.04em] uppercase lg:px-5"
            >
              {{ column }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(item, index) in items"
            :key="item.id"
            class="animate-fade border-b border-line last:border-0 hover:bg-brand-soft/50"
            :style="{ animationDelay: `${Math.min(index, 10) * 30}ms` }"
          >
            <td class="px-4 py-3.5 lg:px-5">{{ formatDateTime(item.fecha) }}</td>
            <td class="px-4 py-3.5 lg:px-5">{{ item.monedaOrigen }} → {{ item.monedaDestino }}</td>
            <td class="px-4 py-3.5 text-right lg:px-5">
              {{ formatMoney(item.monto, item.monedaOrigen) }}
            </td>
            <td class="px-4 py-3.5 text-right text-muted lg:px-5">
              {{ formatRate(item.tipoCambio) }}
            </td>
            <td class="px-4 py-3.5 text-right font-semibold lg:px-5">
              {{ formatMoney(item.montoCambiado, item.monedaDestino) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <ul class="divide-y divide-line md:hidden" aria-label="Operaciones">
      <li
        v-for="(item, index) in items"
        :key="item.id"
        class="flex animate-fade flex-col gap-1 px-4 py-3.5 tabular-nums"
        :style="{ animationDelay: `${Math.min(index, 10) * 30}ms` }"
      >
        <div class="flex items-center justify-between gap-3 text-[13px] text-muted">
          <span>{{ formatDateTime(item.fecha) }}</span>
          <span class="font-medium">{{ item.monedaOrigen }} → {{ item.monedaDestino }}</span>
        </div>
        <p class="text-[15px]">
          {{ formatMoney(item.monto, item.monedaOrigen) }} →
          <span class="font-semibold">{{
            formatMoney(item.montoCambiado, item.monedaDestino)
          }}</span>
        </p>
        <p class="text-[13px] text-muted">Tipo de cambio {{ formatRate(item.tipoCambio) }}</p>
      </li>
    </ul>
  </div>
</template>
