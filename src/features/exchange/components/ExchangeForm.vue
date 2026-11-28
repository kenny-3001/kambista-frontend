<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'

import { isApiError } from '@/shared/api/api-error'
import { formatAmount, formatMoney, formatRate } from '@/shared/format'
import { useForm } from '@/shared/forms/use-form'
import { isCurrency } from '@/shared/money/currency'
import AlertMessage from '@/shared/ui/AlertMessage.vue'
import AppButton from '@/shared/ui/AppButton.vue'
import { toFormAlert, type FormAlert } from '@/shared/ui/alert'

import { exchangeApi, type ExchangeRateDto, type TransactionDto } from '../api/exchange-api'
import {
  appliedRate,
  appliedSide,
  convert,
  normalizeAmount,
  sanitizeAmountInput,
  type RatePrices,
} from '../exchange-math'
import { amountHint, validateExchange, type ExchangeForm } from '../validation'
import CurrencySelect from './CurrencySelect.vue'

const props = defineProps<{ rate: ExchangeRateDto | null }>()
const emit = defineEmits<{
  created: [transaction: TransactionDto]
  /** The SUNAT price the operation on screen uses, for the rate card. */
  applied: [side: 'buy' | 'sell' | null]
}>()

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

/**
 * Sending is two steps: the form, then a summary to confirm. Money moves
 * on the second click only, after the person has seen both amounts.
 */
const step = ref<'edit' | 'review'>('edit')
const reviewTitle = ref<HTMLElement | null>(null)
const amountInput = ref<HTMLInputElement | null>(null)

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
  const received = convert(amount, from, prices.value).toString()
  return {
    result: formatAmount(received),
    sent: formatMoney(amount, from),
    received: formatMoney(received, to),
    rateLabel: `${from === 'USD' ? 'Venta' : 'Compra'} ${formatRate(rate)}`,
    formula: `${formatAmount(amount)} ${from === 'USD' ? '×' : '÷'} ${formatRate(rate)}`,
  }
})

/**
 * Why there is no estimate, said where the estimate would be. The box keeps
 * its height, so nothing moves under the pointer. Once the form was sent,
 * the error below the field takes over.
 */
const hint = computed(() => {
  if (preview.value || form.errors.value.monto || form.errors.value.monedaDestino) return null
  const { monedaOrigen, monedaDestino } = form.values
  if (monedaOrigen && monedaOrigen === monedaDestino) return 'Elige monedas distintas'
  return amountHint(form.values, prices.value) ?? null
})

// The amount reads as "1,500.50" once the person leaves the field, like the
// estimate; while editing it shows exactly what was typed.
const amountFocused = ref(false)
const shownAmount = computed(() => {
  const raw = form.values.monto
  const amount = normalizeAmount(raw)
  if (amountFocused.value || !amount || amountHint(form.values, prices.value)) return raw
  return formatAmount(amount)
})

/** Only numbers get into the amount: anything else is dropped as typed or pasted. */
function onAmountInput(event: Event) {
  const input = event.target as HTMLInputElement
  const clean = sanitizeAmountInput(input.value)
  if (clean !== input.value) {
    // Keep the cursor after what was typed, minus what was dropped before it.
    const caret = sanitizeAmountInput(input.value.slice(0, input.selectionStart ?? 0)).length
    input.value = clean
    input.setSelectionRange(caret, caret)
  }
  form.values.monto = clean
}

watch(
  () => appliedSide(form.values.monedaOrigen, form.values.monedaDestino),
  (side) => emit('applied', side),
  { immediate: true },
)

// Changing anything while reviewing goes back to the form: the summary
// must always match what will be sent.
watch(
  () => ({ ...form.values }),
  () => {
    if (step.value === 'review' && !submitting.value) step.value = 'edit'
  },
)

const reviewing = computed(() => step.value === 'review' && preview.value !== null)

function swapCurrencies() {
  const { monedaOrigen, monedaDestino } = form.values
  form.values.monedaOrigen = monedaDestino
  form.values.monedaDestino = monedaOrigen
}

async function backToEdit() {
  step.value = 'edit'
  await nextTick()
  amountInput.value?.focus()
}

async function submit() {
  failure.value = null
  if (!form.validateAll()) {
    await form.focusFirstInvalid(fieldIds)
    return
  }

  // Without a rate there is no summary to show: the API explains why.
  if (step.value === 'edit' && preview.value) {
    step.value = 'review'
    await nextTick()
    reviewTitle.value?.focus()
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
    step.value = 'edit'
    emit('created', transaction)
    form.reset({ monedaOrigen, monedaDestino })
    // Ready for the next one, without pulling the page away from the receipt.
    await nextTick()
    amountInput.value?.focus({ preventScroll: true })
  } catch (error) {
    step.value = 'edit'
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
            'flex h-16 rounded-xl border-b-2 bg-canvas transition-[background-color,border-color] duration-200 dark:bg-surface-muted',
            form.errors.value.monto || form.errors.value.monedaOrigen
              ? 'border-danger focus-within:bg-brand-soft/60 dark:focus-within:bg-brand-soft/60'
              : 'border-transparent focus-within:border-brand focus-within:bg-brand-soft/60 hover:not-focus-within:bg-line/60 dark:hover:not-focus-within:bg-line dark:focus-within:bg-brand-soft/60',
          ]"
        >
          <input
            :id="fieldIds.monto"
            ref="amountInput"
            :value="shownAmount"
            inputmode="decimal"
            autocomplete="off"
            placeholder="0.00"
            :aria-invalid="form.errors.value.monto ? 'true' : undefined"
            :aria-describedby="form.errors.value.monto ? 'exchange-amount-error' : undefined"
            :class="[
              'min-w-0 flex-1 bg-transparent px-4 text-2xl font-semibold text-ink tabular-nums placeholder:text-muted/60 focus-visible:outline-none',
            ]"
            @input="onAmountInput"
            @focus="amountFocused = true"
            @blur="amountFocused = false"
          />
          <label :for="fieldIds.monedaOrigen" class="sr-only">Moneda que envías</label>
          <CurrencySelect
            :id="fieldIds.monedaOrigen"
            v-model="form.values.monedaOrigen"
            :invalid="Boolean(form.errors.value.monedaOrigen)"
            :described-by="form.errors.value.monedaOrigen ? 'exchange-from-error' : undefined"
          />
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
          class="group/swap flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand-ink shadow-sm transition-[background-color,box-shadow,scale] duration-200 hover:bg-brand/20 hover:shadow-md active:scale-90"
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
            'flex h-16 rounded-xl border-b-2 bg-canvas dark:bg-surface-muted',
            form.errors.value.monedaDestino ? 'border-danger' : 'border-transparent',
          ]"
        >
          <output
            aria-labelledby="exchange-receive-label"
            class="flex min-w-0 flex-1 items-center px-4"
          >
            <!-- A new result remounts the span, which fades it in. -->
            <span
              v-if="preview"
              :key="preview.result"
              class="animate-fade text-2xl font-semibold text-ink tabular-nums"
              >{{ preview.result }}</span
            >
            <span
              v-else-if="hint"
              :key="hint"
              data-hint
              class="animate-fade text-[13px] leading-snug text-danger"
              >{{ hint }}</span
            >
            <span v-else class="text-2xl font-semibold text-muted">—</span>
          </output>
          <label :for="fieldIds.monedaDestino" class="sr-only">Moneda que recibes</label>
          <CurrencySelect
            :id="fieldIds.monedaDestino"
            v-model="form.values.monedaDestino"
            :invalid="Boolean(form.errors.value.monedaDestino)"
            :described-by="form.errors.value.monedaDestino ? 'exchange-to-error' : undefined"
          />
        </div>
        <p
          v-if="form.errors.value.monedaDestino"
          id="exchange-to-error"
          class="text-[13px] text-danger"
        >
          {{ form.errors.value.monedaDestino }}
        </p>
      </div>

      <div
        v-if="reviewing && preview"
        role="group"
        aria-labelledby="exchange-review-title"
        class="flex animate-slide-down flex-col gap-4 rounded-xl bg-brand-soft/60 p-4 sm:p-5"
        @keydown.esc="backToEdit"
      >
        <h3
          id="exchange-review-title"
          ref="reviewTitle"
          tabindex="-1"
          class="text-[15px] font-semibold focus:outline-none"
        >
          Revisa tu operación
        </h3>
        <dl class="flex flex-col gap-2.5 text-sm">
          <div class="flex items-baseline justify-between gap-4">
            <dt class="text-muted">Envías</dt>
            <dd class="font-semibold tabular-nums">{{ preview.sent }}</dd>
          </div>
          <div class="flex items-baseline justify-between gap-4">
            <dt class="text-muted">Recibes (estimado)</dt>
            <dd class="text-lg font-semibold tabular-nums">{{ preview.received }}</dd>
          </div>
          <div class="flex items-baseline justify-between gap-4 border-t border-line pt-2.5">
            <dt class="text-muted">Tipo de cambio</dt>
            <dd class="tabular-nums">{{ preview.rateLabel }}</dd>
          </div>
        </dl>
        <p class="text-[13px] leading-relaxed text-muted">
          Se registra con el tipo de cambio vigente al confirmar y se redondea a 2 decimales.
        </p>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_2fr]">
          <AppButton
            variant="surface"
            class="order-2 h-12 sm:order-1"
            :disabled="submitting"
            @click="backToEdit"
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
              <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
            </svg>
            Editar
          </AppButton>
          <AppButton type="submit" class="order-1 h-12 text-base sm:order-2" :loading="submitting">
            <svg
              v-if="!submitting"
              class="size-4.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            {{ submitting ? 'Registrando…' : 'Confirmar cambio' }}
          </AppButton>
        </div>
      </div>

      <template v-else>
        <dl
          v-if="preview"
          class="flex animate-slide-down flex-wrap justify-between gap-x-4 gap-y-1 rounded-lg bg-canvas px-4 py-3 text-sm dark:bg-surface-muted"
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
          {{ submitting ? 'Registrando…' : 'Continuar' }}
        </AppButton>
        <p class="text-[13px] leading-relaxed text-muted">
          Antes de registrar verás un resumen para confirmar. El monto final se calcula con el tipo
          de cambio vigente al confirmar.
        </p>
      </template>
    </form>
  </section>
</template>
