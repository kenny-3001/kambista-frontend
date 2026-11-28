import { describe, expect, it } from 'vitest'

import {
  addDays,
  addMonths,
  dayLabel,
  daysInRange,
  defaultRange,
  isCalendarDate,
  monthGrid,
  monthOf,
  monthTitle,
  peruToday,
} from '../history-range'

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

describe('defaultRange', () => {
  it('is the last 7 days', () => {
    expect(defaultRange('2026-11-26')).toEqual({ startDate: '2026-11-20', endDate: '2026-11-26' })
  })
})

describe('calendar helpers', () => {
  it('moves between months, across years', () => {
    expect(monthOf('2026-11-26')).toBe('2026-11')
    expect(addMonths('2026-11', 2)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
  })

  it('lays out a month in weeks from Monday', () => {
    // November 2026 starts on a Sunday: six empty cells before the 1st.
    const november = monthGrid('2026-11')
    expect(november.slice(0, 7)).toEqual([null, null, null, null, null, null, '2026-11-01'])
    expect(november.filter(Boolean)).toHaveLength(30)
    // February 2024 is a leap month and starts on a Thursday.
    const february = monthGrid('2024-02')
    expect(february.indexOf('2024-02-01')).toBe(3)
    expect(february[february.length - 1]).toBe('2024-02-29')
  })

  it('names months and days in Spanish', () => {
    expect(monthTitle('2026-11')).toBe('Noviembre 2026')
    expect(dayLabel('2026-11-26')).toBe('jueves, 26 de noviembre de 2026')
  })

  it('counts the days of a range, both ends included', () => {
    expect(daysInRange('2026-11-20', '2026-11-26')).toBe(7)
    expect(daysInRange('2026-11-26', '2026-11-26')).toBe(1)
    expect(daysInRange('2026-10-30', '2026-11-02')).toBe(4)
  })
})
