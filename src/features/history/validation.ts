import type { FieldErrors } from '@/shared/forms/use-form'

import { isCalendarDate } from './history-range'

/** Same rules as the API; `reversed` is its exact text. */
export const HISTORY_MESSAGES = {
  startRequired: 'Elige la fecha de inicio',
  endRequired: 'Elige la fecha de fin',
  reversed: 'La fecha de inicio no puede ser posterior a la fecha de fin',
  userIdTooLong: 'El ID de usuario no es válido',
} as const

/** The API rejects longer user ids. */
export const USER_ID_MAX_LENGTH = 100

export interface HistoryFilters {
  /** YYYY-MM-DD, as given by a date input ('' when empty or incomplete). */
  startDate: string
  endDate: string
  /** Only admins can fill it; empty means their own history. */
  userId: string
}

export function validateHistoryFilters(values: HistoryFilters): FieldErrors<HistoryFilters> {
  const errors: FieldErrors<HistoryFilters> = {}
  const startOk = isCalendarDate(values.startDate)
  const endOk = isCalendarDate(values.endDate)

  if (!startOk) errors.startDate = HISTORY_MESSAGES.startRequired
  if (!endOk) errors.endDate = HISTORY_MESSAGES.endRequired
  // Dates in YYYY-MM-DD compare correctly as text.
  if (startOk && endOk && values.startDate > values.endDate) {
    errors.endDate = HISTORY_MESSAGES.reversed
  }
  if (values.userId.trim().length > USER_ID_MAX_LENGTH) {
    errors.userId = HISTORY_MESSAGES.userIdTooLong
  }
  return errors
}
