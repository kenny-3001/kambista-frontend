import { describe, expect, it } from 'vitest'

import { addDays, defaultRange, isCalendarDate, peruToday, RANGE_SHORTCUTS } from '../history-range'

const shortcut = (id: string) => RANGE_SHORTCUTS.find((s) => s.id === id)!

describe('peruToday', () => {
  it('is the date in Peru, which is behind UTC', () => {
    // 03:00 UTC on the 27th is still 22:00 on the 26th in Lima.
    expect(peruToday(new Date('2026-11-27T03:00:00Z'))).toBe('2026-11-26')
    expect(peruToday(new Date('2026-11-27T05:00:00Z'))).toBe('2026-11-27')
  })
})

describe('isCalendarDate', () => {
  it.each(['2026-11-26', '2024-02-29'])('accepts %s', (value) => {
    expect(isCalendarDate(value)).toBe(true)
  })

  it.each(['', '2026-02-29', '2026-13-01', '26/11/2026', '2026-11-26T00:00'])(
    'rejects "%s"',
    (value) => {
      expect(isCalendarDate(value)).toBe(false)
    },
  )
})

describe('addDays', () => {
  it('crosses months and years', () => {
    expect(addDays('2026-11-26', -6)).toBe('2026-11-20')
    expect(addDays('2026-03-02', -6)).toBe('2026-02-24')
    expect(addDays('2027-01-03', -6)).toBe('2026-12-28')
  })
})

describe('range shortcuts', () => {
  it('cover today, the last 7 days and the current month', () => {
    expect(shortcut('today').range('2026-11-26')).toEqual({
      startDate: '2026-11-26',
      endDate: '2026-11-26',
    })
    expect(shortcut('last-7-days').range('2026-11-26')).toEqual({
      startDate: '2026-11-20',
      endDate: '2026-11-26',
    })
    expect(shortcut('this-month').range('2026-11-26')).toEqual({
      startDate: '2026-11-01',
      endDate: '2026-11-26',
    })
  })

  it('default to the last 7 days', () => {
    expect(defaultRange('2026-11-26')).toEqual(shortcut('last-7-days').range('2026-11-26'))
  })
})
