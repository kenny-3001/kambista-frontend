import { ApiError, toApiError } from './api-error'

type QueryValue = string | number | undefined

export interface RequestOptions {
  body?: unknown
  /** Empty and undefined values are left out of the URL. */
  query?: Record<string, QueryValue>
  /** Set to false for endpoints that must not carry the access token. */
  auth?: boolean
  signal?: AbortSignal
}

export interface ApiResponse<T> {
  data: T
  headers: Headers
}

/** How the client reaches the session, wired once at startup. */
export interface AuthHandlers {
  getAccessToken(): string | null
  /**
   * Renews the session. Resolves false when it cannot be renewed; rejects
   * only when the server could not be reached.
   */
  refresh(): Promise<boolean>
  /** Called when the session is over and the user must log in again. */
  onSessionExpired(): void
}

/** 401 codes that mean "the access token expired": worth renewing it. */
const ACCESS_TOKEN_ERRORS = new Set(['MISSING_ACCESS_TOKEN', 'INVALID_ACCESS_TOKEN'])

export type HttpClient = ReturnType<typeof createHttpClient>

export function createHttpClient(baseUrl: string) {
  let auth: AuthHandlers | null = null

  async function send(
    method: string,
    path: string,
    options: RequestOptions,
    accessToken: string | null,
  ): Promise<Response> {
    const url = new URL(`${baseUrl}${path}`)
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined && value !== '') {
        url.searchParams.set(key, String(value))
      }
    }

    const headers: Record<string, string> = { Accept: 'application/json' }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json'
    }
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`
    }

    try {
      return await fetch(url, {
        method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: options.signal,
      })
    } catch (error) {
      // A cancelled request is not a connection problem.
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw error
      }
      throw ApiError.network()
    }
  }

  /**
   * fetch resolves once the headers arrive; the body comes after. A request
   * cancelled while its body downloads must still read as cancelled, not as
   * an unreadable answer.
   */
  function rethrowIfAborted(error: unknown, signal: AbortSignal | undefined): void {
    if (signal?.aborted) {
      throw error
    }
  }

  async function readError(response: Response, signal?: AbortSignal): Promise<ApiError> {
    const body: unknown = await response.json().catch((error: unknown) => {
      rethrowIfAborted(error, signal)
      return null
    })
    return toApiError(response.status, body, response.headers.get('Retry-After'))
  }

  async function request<T>(
    method: string,
    path: string,
    options: RequestOptions = {},
  ): Promise<ApiResponse<T>> {
    const session = options.auth === false ? null : auth
    let response = await send(method, path, options, session?.getAccessToken() ?? null)

    if (session && response.status === 401) {
      const error = await readError(response, options.signal)
      if (!ACCESS_TOKEN_ERRORS.has(error.code)) {
        throw error
      }
      // Network failures while renewing propagate: being offline is not a
      // reason to close the session.
      if (!(await session.refresh())) {
        session.onSessionExpired()
        throw error
      }
      response = await send(method, path, options, session.getAccessToken())
      if (response.status === 401) {
        session.onSessionExpired()
        throw await readError(response, options.signal)
      }
    }

    if (!response.ok) {
      throw await readError(response, options.signal)
    }
    if (response.status === 204) {
      return { data: undefined as T, headers: response.headers }
    }
    try {
      return { data: (await response.json()) as T, headers: response.headers }
    } catch (error) {
      rethrowIfAborted(error, options.signal)
      throw ApiError.unexpected(response.status)
    }
  }

  return {
    useAuth(handlers: AuthHandlers) {
      auth = handlers
    },
    get: <T>(path: string, options?: RequestOptions) => request<T>('GET', path, options),
    post: <T>(path: string, options?: RequestOptions) => request<T>('POST', path, options),
  }
}
