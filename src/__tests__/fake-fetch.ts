import { vi } from 'vitest'

export interface RecordedRequest {
  method: string
  url: URL
  headers: Headers
  body: unknown
}

type Handler = (request: RecordedRequest) => Response | Promise<Response>

/** A JSON response, as the API would send it. */
export function json(status: number, body?: unknown, headers: Record<string, string> = {}) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

/** An error in the API's unified format. */
export function apiError(status: number, error: string, message: string) {
  return json(status, { statusCode: status, error, message })
}

/**
 * Replaces the global fetch with `handler` and records every request.
 * Undo it with `vi.unstubAllGlobals()`.
 */
export function mockFetch(handler: Handler) {
  const requests: RecordedRequest[] = []
  const fetchMock = vi.fn<typeof fetch>(async (input, init = {}) => {
    const request: RecordedRequest = {
      method: init.method ?? 'GET',
      url: new URL(String(input)),
      headers: new Headers(init.headers),
      body: typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
    }
    requests.push(request)
    return handler(request)
  })
  vi.stubGlobal('fetch', fetchMock)
  return { requests, fetchMock }
}
