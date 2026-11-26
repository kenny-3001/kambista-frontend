import type { LocationQuery, LocationQueryRaw } from 'vue-router'

import { defaultRange } from './history-range'
import { validateHistoryFilters } from './validation'

/** What the history page shows; it lives in the URL. */
export interface HistoryQuery {
  startDate: string
  endDate: string
  /** '' for the requester's own history. */
  userId: string
  page: number
}

function first(value: LocationQuery[string] | undefined): string {
  const single = Array.isArray(value) ? value[0] : value
  return typeof single === 'string' ? single : ''
}

/**
 * Reads the URL into a query the API accepts. A missing or broken range falls
 * back to the default, a bad page to 1, and only admins keep a userId.
 */
export function readHistoryQuery(
  query: LocationQuery,
  options: { today: string; canChooseUser: boolean },
): HistoryQuery {
  const filters = {
    startDate: first(query.startDate),
    endDate: first(query.endDate),
    userId: options.canChooseUser ? first(query.userId).trim() : '',
  }
  const errors = validateHistoryFilters(filters)
  const range =
    errors.startDate || errors.endDate
      ? defaultRange(options.today)
      : { startDate: filters.startDate, endDate: filters.endDate }

  const page = Number(first(query.page))
  return {
    ...range,
    userId: errors.userId ? '' : filters.userId,
    page: Number.isInteger(page) && page > 0 ? page : 1,
  }
}

/** The URL for a query: no empty user and no page 1, to keep it short. */
export function toRouteQuery(query: HistoryQuery): LocationQueryRaw {
  return {
    startDate: query.startDate,
    endDate: query.endDate,
    ...(query.userId ? { userId: query.userId } : {}),
    ...(query.page > 1 ? { page: String(query.page) } : {}),
  }
}

/** Identifies a query, to tell whether two of them ask for the same thing. */
export function historyQueryKey(query: HistoryQuery): string {
  return [query.startDate, query.endDate, query.userId, query.page].join('|')
}
