<script setup lang="ts">
import { ref } from 'vue'

import type { TransactionDto } from '../api/exchange-api'
import ExchangeForm from '../components/ExchangeForm.vue'
import LastOperation from '../components/LastOperation.vue'
import RateCard from '../components/RateCard.vue'
import { useExchangeRate } from '../composables/use-exchange-rate'

const { rate, loading, problem, refreshFailed, reload } = useExchangeRate()
const lastTransaction = ref<TransactionDto | null>(null)
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-col gap-1.5">
      <h1 class="text-2xl font-bold tracking-tight sm:text-[28px]">Cambiar divisas</h1>
      <p class="text-muted">Dólares y soles con el tipo de cambio oficial de SUNAT.</p>
    </div>

    <!-- On phones the rate comes first; on wide screens it sits beside the form. -->
    <div
      class="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:grid-rows-[auto_1fr]"
    >
      <RateCard
        class="lg:col-start-2 lg:row-start-1"
        :rate="rate"
        :loading="loading"
        :problem="problem"
        :refresh-failed="refreshFailed"
        @retry="reload"
      />
      <ExchangeForm
        class="lg:col-start-1 lg:row-span-2 lg:row-start-1"
        :rate="rate"
        @created="lastTransaction = $event"
      />
      <LastOperation
        v-if="lastTransaction"
        class="lg:col-start-2 lg:row-start-2"
        :transaction="lastTransaction"
      />
    </div>
  </div>
</template>
