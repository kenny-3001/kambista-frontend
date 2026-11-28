import { describe, expect, it } from 'vitest'

import { HISTORY_MESSAGES, validateHistoryFilters, type HistoryFilters } from '../validation'

const filters = (overrides: Partial<HistoryFilters> = {}): HistoryFilters => ({
  startDate: '2026-11-20',
  endDate: '2026-11-26',
  userId: '',
  ...overrides,
})

describe('validateHistoryFilters (same rules as the API)', () => {
  it('accepts a range, also of a single day', () => {
    expect(validateHistoryFilters(filters())).toEqual({})
    expect(validateHistoryFilters(filters({ startDate: '2026-11-26' }))).toEqual({})
  })

  it('asks for both dates', () => {
    expect(validateHistoryFilters(filters({ startDate: '', endDate: '' }))).toEqual({
      startDate: HISTORY_MESSAGES.startRequired,
      endDate: HISTORY_MESSAGES.endRequired,
    })
    expect(validateHistoryFilters(filters({ endDate: '2026-02-30' }))).toEqual({
      endDate: HISTORY_MESSAGES.endRequired,
    })
  })

  it('does not accept a start after the end, and says it on the end', () => {
    expect(validateHistoryFilters(filters({ startDate: '2026-11-27' }))).toEqual({
      endDate: HISTORY_MESSAGES.reversed,
    })
  })

  it('limits the user id to what the API accepts', () => {
    expect(validateHistoryFilters(filters({ userId: 'a'.repeat(101) }))).toEqual({
      userId: HISTORY_MESSAGES.userIdTooLong,
    })
  })
})
