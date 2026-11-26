/** One invalid field, as reported by the API in `details`. */
export interface FieldError {
  field: string
  message: string
}

export const NETWORK_ERROR = 'NETWORK_ERROR'
export const UNEXPECTED_RESPONSE = 'UNEXPECTED_RESPONSE'

/**
 * An error answered by the API in its unified format
 * `{ statusCode, error, message, details? }`, or a failure to reach it.
 * `message` is already in Spanish and ready to show to the user.
 */
export class ApiError extends Error {
  constructor(
    /** HTTP status; 0 when the server could not be reached. */
    readonly status: number,
    /** Stable code, e.g. SAME_CURRENCY or VALIDATION_ERROR. */
    readonly code: string,
    message: string,
    readonly details: FieldError[] = [],
    /** Seconds to wait before retrying, from the Retry-After header. */
    readonly retryAfterSeconds?: number,
  ) {
    super(message)
    this.name = 'ApiError'
  }

  static network(): ApiError {
    return new ApiError(
      0,
      NETWORK_ERROR,
      'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
    )
  }

  static unexpected(status: number): ApiError {
    return new ApiError(
      status,
      UNEXPECTED_RESPONSE,
      'Ocurrió un error inesperado. Intenta nuevamente más tarde.',
    )
  }

  /** The server's message for a field, if it reported one. */
  fieldMessage(field: string): string | undefined {
    return this.details.find((detail) => detail.field === field)?.message
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

/** Reads the unified error body; anything else becomes an unexpected error. */
export function toApiError(status: number, body: unknown, retryAfter: string | null): ApiError {
  if (!isErrorBody(body)) {
    return ApiError.unexpected(status)
  }
  const seconds = retryAfter === null ? NaN : Number(retryAfter)
  return new ApiError(
    status,
    body.error,
    body.message,
    body.details ?? [],
    Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined,
  )
}

interface ErrorBody {
  error: string
  message: string
  details?: FieldError[]
}

function isErrorBody(body: unknown): body is ErrorBody {
  if (typeof body !== 'object' || body === null) {
    return false
  }
  const { error, message, details } = body as Record<string, unknown>
  return (
    typeof error === 'string' &&
    typeof message === 'string' &&
    (details === undefined ||
      (Array.isArray(details) &&
        details.every(
          (d: unknown) =>
            typeof d === 'object' &&
            d !== null &&
            typeof (d as FieldError).field === 'string' &&
            typeof (d as FieldError).message === 'string',
        )))
  )
}
