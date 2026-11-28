<script setup lang="ts">
import { nextTick, ref } from 'vue'

import type { TransactionDto } from '../api/exchange-api'
import ExchangeForm from '../components/ExchangeForm.vue'
import LastOperation from '../components/LastOperation.vue'
import RateCard from '../components/RateCard.vue'
import RateStrip from '../components/RateStrip.vue'
import { useExchangeRate } from '../composables/use-exchange-rate'

const { rate, loading, problem, refreshFailed, reload } = useExchangeRate()
const lastTransaction = ref<TransactionDto | null>(null)
/** The price the operation being typed uses, highlighted on the rate. */
const applied = ref<'buy' | 'sell' | null>(null)
const lastOperation = ref<InstanceType<typeof LastOperation> | null>(null)

/**
 * On phones the confirmation appears below the form, possibly off screen:
 * scroll just enough to show it (screen readers already announce it).
 */
async function showCreated(transaction: TransactionDto) {
  lastTransaction.value = transaction
  await nextTick()
  const element: unknown = lastOperation.value?.$el
  if (element instanceof HTMLElement) {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    element.scrollIntoView?.({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' })
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-col gap-1.5">
      <h1 class="text-2xl font-bold tracking-tight sm:text-[28px]">Cambiar divisas</h1>
      <p class="text-muted">Dólares y soles con el tipo de cambio oficial de SUNAT.</p>
    </div>

    <!--
      Phones: a compact rate band, then the form right away, then the receipt.
      Wide screens: the form, with the full rate card and the receipt beside it.
    -->
    <div
      class="grid grid-cols-[minmax(0,1fr)] items-start gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:grid-rows-[auto_1fr]"
    >
      <div class="lg:hidden">
        <RateStrip
          :rate="rate"
          :loading="loading"
          :problem="problem"
          :refresh-failed="refreshFailed"
          :applied="applied"
          @retry="reload"
        />
      </div>
      <div class="hidden lg:col-start-2 lg:row-start-1 lg:block">
        <RateCard
          :rate="rate"
          :loading="loading"
          :problem="problem"
          :refresh-failed="refreshFailed"
          :applied="applied"
          @retry="reload"
        />
      </div>
      <ExchangeForm
        class="lg:col-start-1 lg:row-span-2 lg:row-start-1"
        :rate="rate"
        :refresh-rate="reload"
        @created="showCreated"
        @applied="applied = $event"
      />
      <LastOperation
        v-if="lastTransaction"
        ref="lastOperation"
        class="lg:col-start-2 lg:row-start-2"
        :transaction="lastTransaction"
      />
    </div>
  </div>
</template>
