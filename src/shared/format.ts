import { CURRENCY_SYMBOLS, type Currency } from './money/currency'

/** Dates and times are always shown in Peru's time. */
const TIME_ZONE = 'America/Lima'
const LOCALE = 'es-PE'

const amountFormat = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const rateFormat = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
})
const dateFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})
const timeFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** 1250.5 → "1,250.50" */
export function formatAmount(amount: number | string): string {
  return amountFormat.format(Number(amount))
}

/** (1250.5, 'PEN') → "S/ 1,250.50" */
export function formatMoney(amount: number | string, currency: Currency): string {
  return `${CURRENCY_SYMBOLS[currency]} ${formatAmount(amount)}`
}

/** 3.5 → "3.500" (SUNAT publishes three decimals) */
export function formatRate(rate: number): string {
  return rateFormat.format(rate)
}

/** ISO timestamp → "26/11/2026 · 08:13" in Peru's time. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  return `${dateFormat.format(date)} · ${timeFormat.format(date)}`
}

/** A calendar date "2026-11-26" → "26/11/2026" (no time zone involved). */
export function formatCalendarDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-')
  return `${day}/${month}/${year}`
}

/** How long ago, in words: "hace unos segundos", "hace 40 s", "hace 3 min". */
export function formatElapsed(iso: string, now: Date): string {
  const seconds = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 1000))
  if (seconds < 10) return 'hace unos segundos'
  if (seconds < 60) return `hace ${seconds} s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `hace ${minutes} min`
  return `hace ${Math.floor(minutes / 60)} h`
}
