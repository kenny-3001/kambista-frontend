/** The API reads history dates as whole days in Peru's time. */
const TIME_ZONE = 'America/Lima'
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const ONE_DAY_MS = 24 * 60 * 60 * 1000

const dayParts = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** A range of calendar days (YYYY-MM-DD), both ends included. */
export interface DateRange {
  startDate: string
  endDate: string
}

/** Today's date in Peru, e.g. "2026-11-26", whatever the device's zone. */
export function peruToday(now: Date = new Date()): string {
  const parts = Object.fromEntries(dayParts.formatToParts(now).map((p) => [p.type, p.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

/** True for a real calendar date in YYYY-MM-DD (rejects 2026-02-30). */
export function isCalendarDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value)
  if (!match) return false
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number]
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  )
}

/** "2026-11-26" + (-6) → "2026-11-20". Expects a valid calendar date. */
export function addDays(date: string, days: number): string {
  const time = new Date(`${date}T00:00:00Z`).getTime() + days * ONE_DAY_MS
  return new Date(time).toISOString().slice(0, 10)
}

/** What the page shows when no range was chosen: the last 7 days. */
export function defaultRange(today: string): DateRange {
  return { startDate: addDays(today, -6), endDate: today }
}

/** "2026-11-26" → "2026-11": the month a day belongs to. */
export function monthOf(date: string): string {
  return date.slice(0, 7)
}

/** "2026-11" + 2 → "2027-01". */
export function addMonths(month: string, months: number): string {
  const [year, monthNumber] = month.split('-').map(Number) as [number, number]
  const date = new Date(Date.UTC(year, monthNumber - 1 + months, 1))
  return date.toISOString().slice(0, 7)
}

/**
 * The days of a month laid out in weeks from Monday, as calendars in Peru
 * show them: empty cells (null) before the 1st, then each date.
 */
export function monthGrid(month: string): (string | null)[] {
  const [year, monthNumber] = month.split('-').map(Number) as [number, number]
  const first = new Date(Date.UTC(year, monthNumber - 1, 1))
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  // getUTCDay: Sunday 0 … Saturday 6; with Monday first, Sunday is the 7th.
  const blanks = (first.getUTCDay() + 6) % 7
  const cells: (string | null)[] = Array.from({ length: blanks }, () => null)
  for (let day = 1; day <= days; day++) {
    cells.push(`${month}-${String(day).padStart(2, '0')}`)
  }
  return cells
}

const monthTitleFormat = new Intl.DateTimeFormat('es-PE', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const dayLabelFormat = new Intl.DateTimeFormat('es-PE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

/** "2026-11" → "Noviembre 2026". */
export function monthTitle(month: string): string {
  const text = monthTitleFormat.format(new Date(`${month}-01T00:00:00Z`)).replace(' de ', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** "2026-11-26" → "jueves, 26 de noviembre de 2026", read by screen readers. */
export function dayLabel(date: string): string {
  return dayLabelFormat.format(new Date(`${date}T00:00:00Z`))
}

/** Days from one date to another, both included: 20/11 → 26/11 is 7. */
export function daysInRange(startDate: string, endDate: string): number {
  const start = new Date(`${startDate}T00:00:00Z`).getTime()
  const end = new Date(`${endDate}T00:00:00Z`).getTime()
  return Math.round((end - start) / ONE_DAY_MS) + 1
}
