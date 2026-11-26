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

export interface RangeShortcut {
  id: 'today' | 'last-7-days' | 'this-month'
  label: string
  range(today: string): DateRange
}

export const RANGE_SHORTCUTS: readonly RangeShortcut[] = [
  { id: 'today', label: 'Hoy', range: (today) => ({ startDate: today, endDate: today }) },
  {
    id: 'last-7-days',
    label: 'Últimos 7 días',
    range: (today) => ({ startDate: addDays(today, -6), endDate: today }),
  },
  {
    id: 'this-month',
    label: 'Este mes',
    range: (today) => ({ startDate: `${today.slice(0, 8)}01`, endDate: today }),
  },
]

/** What the page shows when no range was chosen: the last 7 days. */
export function defaultRange(today: string): DateRange {
  return { startDate: addDays(today, -6), endDate: today }
}
