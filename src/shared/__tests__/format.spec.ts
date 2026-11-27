import { describe, expect, it } from 'vitest'

import {
  formatAmount,
  formatCalendarDate,
  formatDateTime,
  formatElapsed,
  formatMoney,
  formatRate,
} from '../format'

describe('format', () => {
  it('shows amounts with two decimals and thousands separators', () => {
    expect(formatAmount(1250.5)).toBe('1,250.50')
    expect(formatAmount('9999999.99')).toBe('9,999,999.99')
    expect(formatMoney(349.6, 'PEN')).toBe('S/ 349.60')
    expect(formatMoney(100, 'USD')).toBe('$ 100.00')
  })

  it('shows rates with the three decimals SUNAT publishes', () => {
    expect(formatRate(3.5)).toBe('3.500')
    expect(formatRate(3.496)).toBe('3.496')
  })

  it("shows dates and times in Peru's time, whatever the browser's zone", () => {
    // 03:30 UTC is 22:30 of the previous day in Lima (UTC-5).
    expect(formatDateTime('2026-11-27T03:30:00.000Z')).toBe('26/11/2026 · 22:30')
  })

  it('shows calendar dates without shifting them by the time zone', () => {
    expect(formatCalendarDate('2026-11-26')).toBe('26/11/2026')
  })

  it.each([
    [0, 'justo ahora'],
    [4, 'justo ahora'],
    [5, 'hace 5 s'],
    [40, 'hace 40 s'],
    [180, 'hace 3 min'],
    [7200, 'hace 2 h'],
    [-30, 'justo ahora'],
  ])('says %i seconds ago as "%s"', (seconds, text) => {
    const now = new Date('2026-11-26T13:00:00Z')
    const then = new Date(now.getTime() - seconds * 1000).toISOString()
    expect(formatElapsed(then, now)).toBe(text)
  })
})
