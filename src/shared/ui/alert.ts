import { isApiError } from '../api/api-error'

export type AlertTone = 'error' | 'warning' | 'success'

export interface FormAlert {
  tone: AlertTone
  message: string
}

export const UNKNOWN_ERROR_MESSAGE = 'Ocurrió un error inesperado. Intenta nuevamente más tarde.'

/** Statuses that mean "try again in a moment" rather than "this is wrong". */
const TEMPORARY_STATUSES = new Set([429, 503])

/**
 * The message to show for a failed action. The API's messages are already
 * written for the user; having to wait (429, 503) is a warning, not an error.
 */
export function toFormAlert(error: unknown): FormAlert {
  if (!isApiError(error)) {
    return { tone: 'error', message: UNKNOWN_ERROR_MESSAGE }
  }
  return {
    tone: TEMPORARY_STATUSES.has(error.status) ? 'warning' : 'error',
    message: error.message,
  }
}
