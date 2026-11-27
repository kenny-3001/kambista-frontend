import Decimal from 'decimal.js'

import type { FieldErrors } from '@/shared/forms/use-form'
import { isCurrency } from '@/shared/money/currency'

import {
  AMOUNT_MAX,
  AMOUNT_MAX_DECIMALS,
  convert,
  hasAmbiguousComma,
  normalizeAmount,
  type RatePrices,
} from './exchange-math'

// The rules the statement asks for, worded as the API words them.
export const EXCHANGE_MESSAGES = {
  amountRequired: 'El monto es obligatorio',
  amountNotANumber: 'El monto debe ser un número',
  amountAmbiguousComma:
    'Escribe el monto sin separar los miles y con punto decimal, por ejemplo 1500.50',
  amountNotPositive: 'El monto debe ser mayor a cero',
  amountTooManyDecimals: `El monto admite como máximo ${AMOUNT_MAX_DECIMALS} decimales`,
  amountTooLarge: 'El monto no puede superar 9,999,999.99',
  amountTooSmall: 'El monto es demasiado pequeño para realizar el cambio',
  sourceRequired: 'La moneda de origen es obligatoria',
  targetRequired: 'La moneda de destino es obligatoria',
  sameCurrency: 'La moneda de origen y la de destino no pueden ser iguales',
} as const

export interface ExchangeForm {
  monto: string
  monedaOrigen: string
  monedaDestino: string
}

function amountError(form: ExchangeForm, prices: RatePrices | null): string | undefined {
  if (form.monto.trim() === '') return EXCHANGE_MESSAGES.amountRequired
  if (hasAmbiguousComma(form.monto)) return EXCHANGE_MESSAGES.amountAmbiguousComma
  const normalized = normalizeAmount(form.monto)
  if (normalized === null) return EXCHANGE_MESSAGES.amountNotANumber

  const amount = new Decimal(normalized)
  if (amount.lessThanOrEqualTo(0)) return EXCHANGE_MESSAGES.amountNotPositive
  if (amount.decimalPlaces() > AMOUNT_MAX_DECIMALS) return EXCHANGE_MESSAGES.amountTooManyDecimals
  if (amount.greaterThan(AMOUNT_MAX)) return EXCHANGE_MESSAGES.amountTooLarge

  // With the rate known, warn before sending what the API would reject:
  // an amount whose result rounds to zero (e.g. S/ 0.01 → $ 0.00).
  const { monedaOrigen: from, monedaDestino: to } = form
  if (prices && isCurrency(from) && isCurrency(to) && from !== to) {
    if (convert(normalized, from, prices).isZero()) return EXCHANGE_MESSAGES.amountTooSmall
  }
  return undefined
}

/**
 * What is wrong with an amount while it is being typed, to explain on the
 * spot why there is no estimate. Stays quiet about an empty field and about
 * zero, which may still become 0.50 with the next keys: the submit reports
 * those.
 */
export function amountHint(form: ExchangeForm, prices: RatePrices | null): string | undefined {
  const error = amountError(form, prices)
  return error === EXCHANGE_MESSAGES.amountRequired || error === EXCHANGE_MESSAGES.amountNotPositive
    ? undefined
    : error
}

function targetError(form: ExchangeForm): string | undefined {
  if (form.monedaDestino === '') return EXCHANGE_MESSAGES.targetRequired
  if (form.monedaOrigen === form.monedaDestino) return EXCHANGE_MESSAGES.sameCurrency
  return undefined
}

export function validateExchange(
  form: ExchangeForm,
  prices: RatePrices | null,
): FieldErrors<ExchangeForm> {
  const errors: FieldErrors<ExchangeForm> = {}
  const monto = amountError(form, prices)
  const monedaOrigen = form.monedaOrigen === '' ? EXCHANGE_MESSAGES.sourceRequired : undefined
  const monedaDestino = targetError(form)
  if (monto) errors.monto = monto
  if (monedaOrigen) errors.monedaOrigen = monedaOrigen
  if (monedaDestino) errors.monedaDestino = monedaDestino
  return errors
}
