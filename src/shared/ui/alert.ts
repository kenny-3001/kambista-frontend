import { isApiError } from '../api/api-error'

export type AlertTone = 'error' | 'warning' | 'success'

export interface FormAlert {
  tone: AlertTone
  message: string
}

export const UNKNOWN_ERROR_MESSAGE = 'Ocurrió un error inesperado. Intenta nuevamente más tarde.'

/**
 * The message to show for a failed action. The API's messages are already
 * written for the user; waiting (429) is a warning, not an error.
 */
export function toFormAlert(error: unknown): FormAlert {
  if (!isApiError(error)) {
    return { tone: 'error', message: UNKNOWN_ERROR_MESSAGE }
  }
  return { tone: error.status === 429 ? 'warning' : 'error', message: error.message }
}
