<script setup lang="ts">
import Decimal from 'decimal.js'
import { computed, nextTick, ref, watch, type Ref } from 'vue'

import { isApiError } from '@/shared/api/api-error'
import { formatAmount, formatMoney, formatRate } from '@/shared/format'
import { useForm } from '@/shared/forms/use-form'
import { isCurrency } from '@/shared/money/currency'
import AlertMessage from '@/shared/ui/AlertMessage.vue'
import AppButton from '@/shared/ui/AppButton.vue'
import { toFormAlert, type FormAlert } from '@/shared/ui/alert'

import { exchangeApi, type ExchangeRateDto, type TransactionDto } from '../api/exchange-api'
import {
  AMOUNT_MAX_DECIMALS,
  amountToSend,
  appliedRate,
  appliedSide,
  convert,
  hasAmbiguousComma,
  normalizeAmount,
  sanitizeAmountInput,
  type RatePrices,
} from '../exchange-math'
import { amountHint, EXCHANGE_MESSAGES, validateExchange, type ExchangeForm } from '../validation'
import CurrencySelect from './CurrencySelect.vue'

const props = defineProps<{
  rate: ExchangeRateDto | null
  /**
   * Asks for the rate in force again (it updates `rate`). Called right
   * before registering, to catch a rate that changed during the review.
   */
  refreshRate?: () => Promise<void>
}>()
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
/** The request that registers is on its way: it can no longer be called back. */
const registering = ref(false)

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
    receivedRaw: received,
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
  if (driver.value === 'receive') return null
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

/** Only numbers get into an amount: anything else is dropped as typed or pasted. */
function keepOnlyAmount(input: HTMLInputElement): string {
  const clean = sanitizeAmountInput(input.value)
  if (clean !== input.value) {
    // Keep the cursor after what was typed, minus what was dropped before it.
    const caret = sanitizeAmountInput(input.value.slice(0, input.selectionStart ?? 0)).length
    input.value = clean
    input.setSelectionRange(caret, caret)
  }
  return clean
}

/**
 * Either amount can be typed, and the one typed last works out the other:
 * what is sent gives what is received, as the API computes it, and what is
 * wanted gives what must be sent. The API always gets the amount to send.
 */
const driver = ref<'send' | 'receive'>('send')
const receiveRaw = ref('')
const receiveFocused = ref(false)

/**
 * Entering an amount selects it whole, so typing replaces it, when it was
 * worked out by the app (typing there means a new amount) or when it changes
 * format: out of focus it reads "1,500.50", in focus "1500.50", and that
 * change would drop a selection made to replace it.
 */
async function selectOnFocus(event: FocusEvent, focused: Ref<boolean>, workedOut: boolean) {
  const input = event.target as HTMLInputElement
  const before = input.value
  focused.value = true
  await nextTick()
  if (document.activeElement !== input) return
  if (workedOut || input.value !== before) input.select()
}

const onAmountFocus = (event: FocusEvent) =>
  selectOnFocus(event, amountFocused, driver.value === 'receive')
const onReceiveFocus = (event: FocusEvent) =>
  selectOnFocus(event, receiveFocused, driver.value === 'send')

function onAmountInput(event: Event) {
  driver.value = 'send'
  form.values.monto = keepOnlyAmount(event.target as HTMLInputElement)
}

function onReceiveInput(event: Event) {
  driver.value = 'receive'
  receiveRaw.value = keepOnlyAmount(event.target as HTMLInputElement)
}

const NO_RATE_MESSAGE =
  'Todavía no tenemos el tipo de cambio, así que no podemos mostrarte el resumen. Espera unos segundos o pulsa "Reintentar" en el tipo de cambio.'

// Once the rate arrives, the notice about waiting for it no longer applies.
watch(prices, (current) => {
  if (current && failure.value?.message === NO_RATE_MESSAGE) failure.value = null
})

const RECEIVE_MESSAGES = {
  notANumber: 'Lo que recibes debe ser un número',
  tooManyDecimals: `Lo que recibes admite como máximo ${AMOUNT_MAX_DECIMALS} decimales`,
} as const

/** What to send for the amount typed in "Recibes", or why it cannot be worked out. */
const fromReceive = computed<{ monto: string; hint: string | null }>(() => {
  const raw = receiveRaw.value
  const { monedaOrigen: from, monedaDestino: to } = form.values
  if (raw.trim() === '') return { monto: '', hint: null }
  if (from && from === to) return { monto: '', hint: 'Elige monedas distintas' }
  if (hasAmbiguousComma(raw)) return { monto: '', hint: EXCHANGE_MESSAGES.amountAmbiguousComma }
  const received = normalizeAmount(raw)
  if (received === null) return { monto: '', hint: RECEIVE_MESSAGES.notANumber }
  const value = new Decimal(received)
  if (value.decimalPlaces() > AMOUNT_MAX_DECIMALS) {
    return { monto: '', hint: RECEIVE_MESSAGES.tooManyDecimals }
  }
  // Zero may still become 0.50; without a rate there is nothing to work out.
  if (value.isZero() || !prices.value || !isCurrency(from)) return { monto: '', hint: null }
  return { monto: amountToSend(received, from, prices.value).toFixed(2), hint: null }
})

// Typing "Recibes" (or changing currencies or rate after it) fills the amount to send.
watch(
  () => (driver.value === 'receive' ? fromReceive.value.monto : null),
  (monto) => {
    if (monto !== null) form.values.monto = monto
  },
)

/** Why there is no amount to send, said in its box while "Recibes" is typed. */
const sendHint = computed(() => {
  if (driver.value !== 'receive' || form.errors.value.monto) return null
  if (fromReceive.value.hint) return fromReceive.value.hint
  return form.values.monto ? (amountHint(form.values, prices.value) ?? null) : null
})

// Out of focus, "Recibes" shows what will really be received, which can be
// a little more than what was typed (see `amountToSend`); in focus, what was
// typed, to keep editing it.
const shownReceive = computed(() => {
  if (driver.value === 'send') return preview.value?.result ?? ''
  if (receiveFocused.value || !preview.value) return receiveRaw.value
  return preview.value.result
})

/** Some amounts cannot be received exactly: say what will be, and for how much. */
const roundingNote = computed(() => {
  const { monedaDestino: to } = form.values
  if (driver.value !== 'receive' || !preview.value || !isCurrency(to)) return null
  const wanted = normalizeAmount(receiveRaw.value)
  if (!wanted || new Decimal(wanted).equals(preview.value.receivedRaw)) return null
  return `No se puede recibir exactamente ${formatMoney(wanted, to)}: con ${preview.value.sent} recibirás ${preview.value.received}.`
})

/** What screen readers hear as the other amount is worked out. */
const liveResult = computed(() => {
  if (driver.value === 'send')
    return preview.value ? `Recibes ${preview.value.received}` : (hint.value ?? '')
  return preview.value ? `Envías ${preview.value.sent}` : (sendHint.value ?? '')
})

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

/**
 * The price the summary was shown with, and the change found on confirming,
 * if any. The API applies the rate in force when it registers (as the
 * statement asks); checking it first means the person never confirms a
 * summary with a price that is no longer the one in force.
 */
const reviewedPrice = ref<number | null>(null)
const rateChange = ref<{ before: number; now: number } | null>(null)

function currentPrice(): number | null {
  const from = form.values.monedaOrigen
  return prices.value && isCurrency(from) ? appliedRate(from, prices.value) : null
}

async function backToEdit() {
  // Once the operation is sent it goes ahead: Escape no longer hides the
  // summary as if it had been cancelled. While the rate is still being
  // checked nothing was sent, so it can still go back.
  if (registering.value) return
  rateChange.value = null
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

  // Without a rate there is no summary to confirm: nothing is registered.
  if (!prices.value) {
    failure.value = { tone: 'warning', message: NO_RATE_MESSAGE }
    return
  }

  if (step.value === 'edit' && preview.value) {
    reviewedPrice.value = currentPrice()
    rateChange.value = null
    step.value = 'review'
    await nextTick()
    reviewTitle.value?.focus()
    return
  }

  submitting.value = true
  // The rate may have changed since the summary was shown: ask for it again,
  // and if the price moved, show the new amounts and ask to confirm again.
  if (step.value === 'review' && props.refreshRate) {
    await props.refreshRate()
    // Left the summary meanwhile (Escape): nothing is registered.
    if (step.value !== 'review') {
      submitting.value = false
      return
    }
    const now = currentPrice()
    if (reviewedPrice.value !== null && now !== null && now !== reviewedPrice.value) {
      rateChange.value = { before: reviewedPrice.value, now }
      reviewedPrice.value = now
      submitting.value = false
      await nextTick()
      reviewTitle.value?.focus()
      return
    }
  }

  const { monto, monedaOrigen, monedaDestino } = form.values
  const amount = normalizeAmount(monto)
  // Already guaranteed by the validation; narrows the types for the request.
  if (!amount || !isCurrency(monedaOrigen) || !isCurrency(monedaDestino)) {
    submitting.value = false
    return
  }

  registering.value = true
  try {
    const transaction = await exchangeApi.createTransaction({
      monedaOrigen,
      monedaDestino,
      monto: Number(amount),
    })
    step.value = 'edit'
    rateChange.value = null
    emit('created', transaction)
    form.reset({ monedaOrigen, monedaDestino })
    driver.value = 'send'
    receiveRaw.value = ''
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
    registering.value = false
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
          <div class="relative flex min-w-0 flex-1">
            <input
              :id="fieldIds.monto"
              ref="amountInput"
              :value="shownAmount"
              inputmode="decimal"
              autocomplete="off"
              :placeholder="sendHint ? '' : '0.00'"
              :aria-invalid="form.errors.value.monto ? 'true' : undefined"
              :aria-describedby="
                form.errors.value.monto
                  ? 'exchange-amount-error'
                  : sendHint
                    ? 'exchange-amount-hint'
                    : undefined
              "
              class="min-w-0 flex-1 bg-transparent px-4 text-2xl font-semibold text-ink tabular-nums placeholder:text-muted/60 focus-visible:outline-none"
              @input="onAmountInput"
              @focus="onAmountFocus"
              @blur="amountFocused = false"
            />
            <span
              v-if="sendHint && !amountFocused"
              id="exchange-amount-hint"
              :key="sendHint"
              data-hint
              class="pointer-events-none absolute inset-y-0 right-2 left-4 flex animate-fade items-center text-[13px] leading-snug text-danger"
              >{{ sendHint }}</span
            >
          </div>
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
        <label for="exchange-receive" class="text-sm font-medium">Recibes</label>
        <div
          :class="[
            'flex h-16 rounded-xl border-b-2 bg-canvas transition-[background-color,border-color] duration-200 dark:bg-surface-muted',
            form.errors.value.monedaDestino
              ? 'border-danger focus-within:bg-brand-soft/60 dark:focus-within:bg-brand-soft/60'
              : 'border-transparent focus-within:border-brand focus-within:bg-brand-soft/60 hover:not-focus-within:bg-line/60 dark:hover:not-focus-within:bg-line dark:focus-within:bg-brand-soft/60',
          ]"
        >
          <div class="relative flex min-w-0 flex-1">
            <input
              id="exchange-receive"
              :value="shownReceive"
              inputmode="decimal"
              autocomplete="off"
              :placeholder="hint ? '' : '0.00'"
              :aria-describedby="hint ? 'exchange-receive-hint' : undefined"
              class="min-w-0 flex-1 bg-transparent px-4 text-2xl font-semibold text-ink tabular-nums placeholder:text-muted/60 focus-visible:outline-none"
              @input="onReceiveInput"
              @focus="onReceiveFocus"
              @blur="receiveFocused = false"
            />
            <span
              v-if="hint && !receiveFocused"
              id="exchange-receive-hint"
              :key="hint"
              data-hint
              class="pointer-events-none absolute inset-y-0 right-2 left-4 flex animate-fade items-center text-[13px] leading-snug text-danger"
              >{{ hint }}</span
            >
          </div>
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

      <p class="sr-only" aria-live="polite">{{ liveResult }}</p>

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
        <AlertMessage v-if="rateChange" tone="warning">
          El tipo de cambio cambió de {{ formatRate(rateChange.before) }} a
          {{ formatRate(rateChange.now) }} mientras revisabas. Los montos ya están actualizados:
          revísalos y confirma de nuevo.
        </AlertMessage>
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
          <p v-if="roundingNote" class="basis-full text-[13px] text-warning-ink">
            {{ roundingNote }}
          </p>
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
