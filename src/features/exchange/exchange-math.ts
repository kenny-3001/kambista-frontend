import Decimal from 'decimal.js'

import type { Currency } from '@/shared/money/currency'

export const AMOUNT_MAX_DECIMALS = 2
export const AMOUNT_MAX = new Decimal('9999999.99')

export interface RatePrices {
  /** Price at which USD is bought (`compra`): used for PEN → USD. */
  buy: number
  /** Price at which USD is sold (`venta`): used for USD → PEN. */
  sell: number
}

const AMOUNT_FORMAT = /^(?:\d+(?:\.\d*)?|\.\d+)$/
/** "1,500" or "1,234,567": commas followed by groups of three digits. */
const THOUSANDS_COMMAS = /^\d+(?:,\d{3})+$/

/**
 * True when a comma could be either a decimal or a thousands separator.
 * The app shows amounts as "1,500.00", so "1,500" may well mean 1500, while
 * a decimal comma would read it as 1.5: such an amount is not guessed.
 */
export function hasAmbiguousComma(raw: string): boolean {
  return THOUSANDS_COMMAS.test(raw.trim())
}

/**
 * The amount as typed, ready to parse: spaces removed and a single comma
 * read as the decimal separator ("100,50" → "100.50"). Returns null when it
 * is not a plain positive number, or its comma is ambiguous ("1,500").
 */
export function normalizeAmount(raw: string): string | null {
  if (hasAmbiguousComma(raw)) return null
  let value = raw.trim()
  if (value.includes(',') && !value.includes('.') && value.split(',').length === 2) {
    value = value.replace(',', '.')
  }
  return AMOUNT_FORMAT.test(value) ? value : null
}

/** Which SUNAT price an exchange uses; null while the pair is not a valid one. */
export function appliedSide(from: string, to: string): 'buy' | 'sell' | null {
  if (from === 'USD' && to === 'PEN') return 'sell'
  if (from === 'PEN' && to === 'USD') return 'buy'
  return null
}

/** "1,500.50": commas that clearly group thousands, with a decimal point. */
const GROUPED_WITH_POINT = /^\d{1,3}(?:,\d{3})+\.\d*$/

/**
 * What the amount field keeps of what is typed or pasted: digits and the
 * decimal separators only, with a single point. "$ 1,500.50", as the app
 * shows amounts, becomes "1500.50". Too many decimals or digits are kept,
 * so the validation can explain the limit.
 */
export function sanitizeAmountInput(raw: string): string {
  let value = raw.replace(/[^\d.,]/g, '')
  if (GROUPED_WITH_POINT.test(value)) value = value.replace(/,/g, '')
  const [whole = '', ...rest] = value.split('.')
  return rest.length > 0 ? `${whole}.${rest.join('')}` : whole
}

/** USD → PEN uses the sell price; PEN → USD the buy price. */
export function appliedRate(from: Currency, prices: RatePrices): number {
  return from === 'USD' ? prices.sell : prices.buy
}

/**
 * Same calculation as the API: USD → PEN `amount × sell`, PEN → USD
 * `amount ÷ buy`, rounded half up to 2 decimals. Decimal arithmetic avoids
 * floating point surprises (10.05 × 3.5 is 35.175, not 35.17499…).
 */
export function convert(amount: string, from: Currency, prices: RatePrices): Decimal {
  const value = new Decimal(amount)
  const rate = appliedRate(from, prices)
  const converted = from === 'USD' ? value.times(rate) : value.dividedBy(rate)
  return converted.toDecimalPlaces(AMOUNT_MAX_DECIMALS, Decimal.ROUND_HALF_UP)
}
