import { describe, expect, it } from 'vitest'

import { historyQueryKey, readHistoryQuery, toRouteQuery } from '../history-query'
import { HISTORY_MESSAGES, validateHistoryFilters } from '../validation'

const TODAY = '2026-11-26'
const asUser = { today: TODAY, canChooseUser: false }
const asAdmin = { today: TODAY, canChooseUser: true }
const LAST_7_DAYS = { startDate: '2026-11-20', endDate: '2026-11-26' }

describe('validateHistoryFilters', () => {
  it('accepts a range, also a single day', () => {
    expect(validateHistoryFilters({ startDate: TODAY, endDate: TODAY, userId: '' })).toEqual({})
  })

  it('asks for both dates', () => {
    expect(validateHistoryFilters({ startDate: '', endDate: '', userId: '' })).toEqual({
      startDate: HISTORY_MESSAGES.startRequired,
      endDate: HISTORY_MESSAGES.endRequired,
    })
  })

  it('rejects a start after the end, on the end date, with the API message', () => {
    expect(validateHistoryFilters({ startDate: '2026-11-27', endDate: TODAY, userId: '' })).toEqual(
      { endDate: 'La fecha de inicio no puede ser posterior a la fecha de fin' },
    )
  })

  it('rejects a user id longer than the API accepts', () => {
    expect(
      validateHistoryFilters({ startDate: TODAY, endDate: TODAY, userId: 'x'.repeat(101) }),
    ).toEqual({ userId: HISTORY_MESSAGES.userIdTooLong })
  })
})

describe('readHistoryQuery', () => {
  it('shows the last 7 days in Peru when no range is given', () => {
    expect(readHistoryQuery({}, asUser)).toEqual({ ...LAST_7_DAYS, userId: '', page: 1 })
  })

  it('reads a valid range and page', () => {
    expect(
      readHistoryQuery({ startDate: '2026-11-01', endDate: '2026-11-10', page: '3' }, asUser),
    ).toEqual({ startDate: '2026-11-01', endDate: '2026-11-10', userId: '', page: 3 })
  })

  it.each([
    ['a missing end', { startDate: '2026-11-01' }],
    ['a date that does not exist', { startDate: '2026-02-30', endDate: '2026-03-01' }],
    ['a reversed range', { startDate: '2026-11-10', endDate: '2026-11-01' }],
  ])('falls back to the default range on %s', (_label, query) => {
    expect(readHistoryQuery(query, asUser)).toMatchObject(LAST_7_DAYS)
  })

  it.each(['0', '-1', '1.5', 'abc'])('reads page "%s" as page 1', (page) => {
    expect(readHistoryQuery({ ...LAST_7_DAYS, page }, asUser).page).toBe(1)
  })

  it('takes the first value of a repeated parameter', () => {
    expect(readHistoryQuery({ ...LAST_7_DAYS, page: ['2', '5'] }, asUser).page).toBe(2)
  })

  it('keeps the user id only for admins', () => {
    const query = { ...LAST_7_DAYS, userId: ' u2 ' }
    expect(readHistoryQuery(query, asUser).userId).toBe('')
    expect(readHistoryQuery(query, asAdmin).userId).toBe('u2')
  })

  it('drops a user id the API would reject', () => {
    expect(readHistoryQuery({ ...LAST_7_DAYS, userId: 'x'.repeat(101) }, asAdmin).userId).toBe('')
  })
})

describe('toRouteQuery', () => {
  it('leaves out an empty user and page 1', () => {
    expect(toRouteQuery({ ...LAST_7_DAYS, userId: '', page: 1 })).toEqual(LAST_7_DAYS)
    expect(toRouteQuery({ ...LAST_7_DAYS, userId: 'u2', page: 2 })).toEqual({
      ...LAST_7_DAYS,
      userId: 'u2',
      page: '2',
    })
  })

  it('round-trips through readHistoryQuery', () => {
    const query = { ...LAST_7_DAYS, userId: 'u2', page: 4 }
    expect(readHistoryQuery(toRouteQuery(query) as Record<string, string>, asAdmin)).toEqual(query)
  })
})

describe('historyQueryKey', () => {
  it('differs when anything asked for differs', () => {
    const base = { ...LAST_7_DAYS, userId: '', page: 1 }
    expect(historyQueryKey(base)).toBe(historyQueryKey({ ...base }))
    expect(historyQueryKey(base)).not.toBe(historyQueryKey({ ...base, page: 2 }))
    expect(historyQueryKey(base)).not.toBe(historyQueryKey({ ...base, userId: 'u2' }))
  })
})
