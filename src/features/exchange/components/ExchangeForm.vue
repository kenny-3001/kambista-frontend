<script setup lang="ts">
import { computed, ref } from 'vue'

import { isApiError } from '@/shared/api/api-error'
import { formatAmount, formatRate } from '@/shared/format'
import { useForm } from '@/shared/forms/use-form'
import { CURRENCIES, CURRENCY_NAMES, isCurrency } from '@/shared/money/currency'
import AlertMessage from '@/shared/ui/AlertMessage.vue'
import AppButton from '@/shared/ui/AppButton.vue'
import { toFormAlert, type FormAlert } from '@/shared/ui/alert'

import { exchangeApi, type ExchangeRateDto, type TransactionDto } from '../api/exchange-api'
import { appliedRate, convert, normalizeAmount, type RatePrices } from '../exchange-math'
import { validateExchange, type ExchangeForm } from '../validation'

const props = defineProps<{ rate: ExchangeRateDto | null }>()
const emit = defineEmits<{ created: [transaction: TransactionDto] }>()

const prices = computed<RatePrices | null>(() =>
  props.rate ? { buy: props.rate.compra, sell: props.rate.venta } : null,
)

const form = useForm<ExchangeForm>(
  { monto: '', monedaOrigen: 'USD', monedaDestino: 'PEN' },
  (values) => validateExchange(values, prices.value),
)
const fieldIds: Record<keyof ExchangeForm, string> = {
  monto: 'exchange-amount',
  monedaOrigen: 'exchange-from',
  monedaDestino: 'exchange-to',
}
const failure = ref<FormAlert | null>(null)
const submitting = ref(false)

/** Shown while typing: same calculation and rounding as the API. */
const preview = computed(() => {
  const { monto, monedaOrigen: from, monedaDestino: to } = form.values
  const amount = normalizeAmount(monto)
  if (!prices.value || !amount || !isCurrency(from) || !isCurrency(to) || from === to) {
    return null
  }
  if (validateExchange(form.values, prices.value).monto) {
    return null
  }
  const rate = appliedRate(from, prices.value)
  return {
    result: formatAmount(convert(amount, from, prices.value).toString()),
    rateLabel: `${from === 'USD' ? 'Venta' : 'Compra'} ${formatRate(rate)}`,
    formula: `${formatAmount(amount)} ${from === 'USD' ? '×' : '÷'} ${formatRate(rate)}`,
  }
})

function swapCurrencies() {
  const { monedaOrigen, monedaDestino } = form.values
  form.values.monedaOrigen = monedaDestino
  form.values.monedaDestino = monedaOrigen
}

async function submit() {
  failure.value = null
  if (!form.validateAll()) {
    await form.focusFirstInvalid(fieldIds)
    return
  }

  const { monto, monedaOrigen, monedaDestino } = form.values
  const amount = normalizeAmount(monto)
  // Already guaranteed by the validation; narrows the types for the request.
  if (!amount || !isCurrency(monedaOrigen) || !isCurrency(monedaDestino)) {
    return
  }

  submitting.value = true
  try {
    const transaction = await exchangeApi.createTransaction({
      monedaOrigen,
      monedaDestino,
      monto: Number(amount),
    })
    emit('created', transaction)
    form.reset({ monedaOrigen, monedaDestino })
  } catch (error) {
    if (isApiError(error) && error.code === 'SAME_CURRENCY') {
      form.setServerError('monedaDestino', error.message)
    } else if (isApiError(error) && error.code === 'INVALID_AMOUNT') {
      form.setServerError('monto', error.message)
    } else if (!(
      isApiError(error) &&
      error.code === 'VALIDATION_ERROR' &&
      form.applyServerErrors(error)
    )) {
      failure.value = toFormAlert(error)
      return
    }
    await form.focusFirstInvalid(fieldIds)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section
    aria-labelledby="exchange-form-title"
    class="card flex animate-rise flex-col gap-5 p-5 sm:p-7"
  >
    <h2 id="exchange-form-title" class="text-base font-semibold">Nueva operación</h2>

    <AlertMessage v-if="failure" :tone="failure.tone">{{ failure.message }}</AlertMessage>

    <form class="flex flex-col gap-5" novalidate @submit.prevent="submit">
      <div class="flex flex-col gap-2">
        <label :for="fieldIds.monto" class="text-sm font-medium">Monto a cambiar</label>
        <div
          :class="[
            'flex h-16 overflow-hidden rounded-[10px] bg-surface',
            form.errors.value.monto || form.errors.value.monedaOrigen
              ? 'border-[1.5px] border-danger'
              : 'border border-line-strong',
          ]"
        >
          <input
            :id="fieldIds.monto"
            v-model="form.values.monto"
            inputmode="decimal"
            autocomplete="off"
            placeholder="0.00"
            :aria-invalid="form.errors.value.monto ? 'true' : undefined"
            :aria-describedby="form.errors.value.monto ? 'exchange-amount-error' : undefined"
            :class="[
              'min-w-0 flex-1 px-4 text-2xl font-semibold text-ink tabular-nums placeholder:text-line-strong focus-visible:outline-offset-[-2px]',
              form.errors.value.monto && 'focus-visible:outline-danger',
            ]"
          />
          <label :for="fieldIds.monedaOrigen" class="sr-only">Moneda que envías</label>
          <select
            :id="fieldIds.monedaOrigen"
            v-model="form.values.monedaOrigen"
            :aria-invalid="form.errors.value.monedaOrigen ? 'true' : undefined"
            :aria-describedby="form.errors.value.monedaOrigen ? 'exchange-from-error' : undefined"
            class="w-40 flex-none border-l border-line bg-canvas px-3 text-[15px] font-semibold text-ink focus-visible:outline-offset-[-2px]"
          >
            <option v-for="currency in CURRENCIES" :key="currency" :value="currency">
              {{ currency }} · {{ CURRENCY_NAMES[currency] }}
            </option>
          </select>
        </div>
        <p
          v-if="form.errors.value.monto"
          id="exchange-amount-error"
          class="text-[13px] text-danger"
        >
          {{ form.errors.value.monto }}
        </p>
        <p
          v-if="form.errors.value.monedaOrigen"
          id="exchange-from-error"
          class="text-[13px] text-danger"
        >
          {{ form.errors.value.monedaOrigen }}
        </p>
      </div>

      <div class="flex items-center gap-3">
        <div class="h-px flex-1 bg-line" />
        <button
          type="button"
          class="group/swap flex size-11 items-center justify-center rounded-full border border-line-strong bg-surface text-ink hover:border-brand hover:bg-brand-soft active:scale-90"
          aria-label="Invertir monedas"
          @click="swapCurrencies"
        >
          <svg
            class="size-4.5 transition-transform duration-500 ease-[var(--ease-spring)] group-hover/swap:rotate-180"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4" />
          </svg>
        </button>
        <div class="h-px flex-1 bg-line" />
      </div>

      <div class="flex flex-col gap-2">
        <span id="exchange-receive-label" class="text-sm font-medium">Recibes (estimado)</span>
        <div
          :class="[
            'flex h-16 overflow-hidden rounded-[10px] bg-surface-muted',
            form.errors.value.monedaDestino ? 'border-[1.5px] border-danger' : 'border border-line',
          ]"
        >
          <output
            aria-labelledby="exchange-receive-label"
            class="flex min-w-0 flex-1 items-center px-4 text-2xl font-semibold tabular-nums"
            :class="preview ? 'text-ink' : 'text-muted'"
          >
            <!-- A new result remounts the span, which fades it in. -->
            <span :key="preview?.result ?? '—'" class="animate-fade">{{
              preview?.result ?? '—'
            }}</span>
          </output>
          <label :for="fieldIds.monedaDestino" class="sr-only">Moneda que recibes</label>
          <select
            :id="fieldIds.monedaDestino"
            v-model="form.values.monedaDestino"
            :aria-invalid="form.errors.value.monedaDestino ? 'true' : undefined"
            :aria-describedby="form.errors.value.monedaDestino ? 'exchange-to-error' : undefined"
            class="w-40 flex-none border-l border-line bg-canvas px-3 text-[15px] font-semibold text-ink focus-visible:outline-offset-[-2px]"
          >
            <option v-for="currency in CURRENCIES" :key="currency" :value="currency">
              {{ currency }} · {{ CURRENCY_NAMES[currency] }}
            </option>
          </select>
        </div>
        <p
          v-if="form.errors.value.monedaDestino"
          id="exchange-to-error"
          class="text-[13px] text-danger"
        >
          {{ form.errors.value.monedaDestino }}
        </p>
      </div>

      <dl
        v-if="preview"
        class="flex animate-slide-down flex-wrap justify-between gap-x-4 gap-y-1 rounded-lg bg-canvas px-4 py-3 text-sm"
      >
        <div class="flex gap-1.5">
          <dt class="text-muted">Tipo de cambio aplicado</dt>
          <dd class="font-semibold tabular-nums">{{ preview.rateLabel }}</dd>
        </div>
        <div class="flex gap-1.5">
          <dt class="text-muted">Cálculo</dt>
          <dd class="tabular-nums">{{ preview.formula }}</dd>
        </div>
      </dl>

      <AppButton type="submit" class="h-12 text-base" :loading="submitting">
        {{ submitting ? 'Registrando…' : 'Confirmar cambio' }}
      </AppButton>
      <p class="text-[13px] leading-relaxed text-muted">
        El monto final se calcula con el tipo de cambio vigente al confirmar y se redondea a 2
        decimales.
      </p>
    </form>
  </section>
</template>
