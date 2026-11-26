import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiError, json, mockFetch } from '@/__tests__/fake-fetch'

import { ApiError, NETWORK_ERROR, UNEXPECTED_RESPONSE } from '../api-error'
import { createHttpClient, type AuthHandlers } from '../http-client'

const BASE = 'http://api.test/v1'

function authHandlers(overrides: Partial<AuthHandlers> = {}) {
  let token = 'old-token'
  return {
    getAccessToken: vi.fn<AuthHandlers['getAccessToken']>(() => token),
    refresh: vi.fn<AuthHandlers['refresh']>(async () => {
      token = 'new-token'
      return true
    }),
    onSessionExpired: vi.fn<AuthHandlers['onSessionExpired']>(),
    ...overrides,
  }
}

const caught = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (e: unknown) => e,
  )

describe('createHttpClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends GET requests with the query, leaving out empty values', async () => {
    const { requests } = mockFetch(() => json(200, [1, 2], { 'X-Total-Count': '2' }))
    const client = createHttpClient(BASE)

    const { data, headers } = await client.get<number[]>('/transactions/history', {
      query: { startDate: '2026-11-20', userId: undefined, page: 1, limit: '' },
    })

    expect(data).toEqual([1, 2])
    expect(headers.get('X-Total-Count')).toBe('2')
    expect(requests[0]?.url.toString()).toBe(
      `${BASE}/transactions/history?startDate=2026-11-20&page=1`,
    )
    expect(requests[0]?.headers.get('Accept')).toBe('application/json')
  })

  it('sends POST bodies as JSON', async () => {
    const { requests } = mockFetch(() => json(201, { id: 'tx-1' }))

    await createHttpClient(BASE).post('/transactions', { body: { monto: 100 } })

    expect(requests[0]).toMatchObject({ method: 'POST', body: { monto: 100 } })
    expect(requests[0]?.headers.get('Content-Type')).toBe('application/json')
  })

  it('adds the access token unless the endpoint opts out', async () => {
    const { requests } = mockFetch(() => json(200, {}))
    const client = createHttpClient(BASE)
    client.useAuth(authHandlers())

    await client.get('/exchange-rate')
    await client.post('/auth/login', { auth: false })

    expect(requests[0]?.headers.get('Authorization')).toBe('Bearer old-token')
    expect(requests[1]?.headers.has('Authorization')).toBe(false)
  })

  it('treats a success without a JSON body as unexpected', async () => {
    mockFetch(() => new Response('ok', { status: 200 }))

    const error = await caught(createHttpClient(BASE).get('/exchange-rate'))

    expect(error).toMatchObject({ status: 200, code: UNEXPECTED_RESPONSE })
  })

  it('answers 204 with no data', async () => {
    mockFetch(() => new Response(null, { status: 204 }))

    await expect(createHttpClient(BASE).post('/auth/logout')).resolves.toMatchObject({
      data: undefined,
    })
  })

  describe('errors', () => {
    it('keeps the code, message and field details of the unified format', async () => {
      mockFetch(() =>
        json(400, {
          statusCode: 400,
          error: 'VALIDATION_ERROR',
          message: 'El monto es obligatorio',
          details: [{ field: 'monto', message: 'El monto es obligatorio' }],
        }),
      )

      const error = await caught(createHttpClient(BASE).post('/transactions', { body: {} }))

      expect(error).toBeInstanceOf(ApiError)
      expect(error).toMatchObject({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'El monto es obligatorio',
      })
      expect((error as ApiError).fieldMessage('monto')).toBe('El monto es obligatorio')
      expect((error as ApiError).fieldMessage('email')).toBeUndefined()
    })

    it('reads how long to wait from Retry-After', async () => {
      mockFetch(() =>
        json(
          429,
          { statusCode: 429, error: 'TOO_MANY_LOGIN_ATTEMPTS', message: 'Espera' },
          { 'Retry-After': '900' },
        ),
      )

      const error = await caught(createHttpClient(BASE).post('/auth/login', { auth: false }))

      expect(error).toMatchObject({ status: 429, retryAfterSeconds: 900 })
    })

    it('turns an unexpected body into a generic error', async () => {
      mockFetch(() => new Response('<html>Bad gateway</html>', { status: 502 }))

      const error = await caught(createHttpClient(BASE).get('/exchange-rate'))

      expect(error).toMatchObject({ status: 502, code: UNEXPECTED_RESPONSE })
    })

    it('reports a server that cannot be reached', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')),
      )

      const error = await caught(createHttpClient(BASE).get('/exchange-rate'))

      expect(error).toMatchObject({
        status: 0,
        code: NETWORK_ERROR,
        message: 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
      })
    })

    it('lets a cancelled request stay a cancellation', async () => {
      vi.stubGlobal(
        'fetch',
        vi
          .fn<typeof fetch>()
          .mockRejectedValue(new DOMException('The operation was aborted', 'AbortError')),
      )

      const error = await caught(createHttpClient(BASE).get('/exchange-rate'))

      expect(error).toMatchObject({ name: 'AbortError' })
    })

    /** Headers arrived; the body is cut off by the cancellation. */
    const cutOffBody = (status: number) =>
      ({
        ok: status < 400,
        status,
        headers: new Headers(),
        json: () => Promise.reject(new DOMException('The operation was aborted', 'AbortError')),
      }) as unknown as Response

    it.each([
      ['a success', 200],
      ['an error', 500],
    ])('stays a cancellation when cancelled while the body of %s downloads', async (_l, status) => {
      const controller = new AbortController()
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>(async () => {
          controller.abort()
          return cutOffBody(status)
        }),
      )

      const error = await caught(
        createHttpClient(BASE).get('/transactions/history', { signal: controller.signal }),
      )

      expect(error).toMatchObject({ name: 'AbortError' })
    })

    it('still reports an unreadable answer that was not cancelled', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>(async () => cutOffBody(200)),
      )

      const error = await caught(createHttpClient(BASE).get('/transactions/history'))

      expect(error).toMatchObject({ code: UNEXPECTED_RESPONSE })
    })
  })

  describe('expired access token', () => {
    const expired = () => apiError(401, 'INVALID_ACCESS_TOKEN', 'El token expiró')

    it('renews the session and retries the request once', async () => {
      const { requests } = mockFetch(({ headers }) =>
        headers.get('Authorization') === 'Bearer new-token' ? json(200, { ok: true }) : expired(),
      )
      const client = createHttpClient(BASE)
      const auth = authHandlers()
      client.useAuth(auth)

      await expect(client.get('/exchange-rate')).resolves.toMatchObject({ data: { ok: true } })

      expect(auth.refresh).toHaveBeenCalledTimes(1)
      expect(requests).toHaveLength(2)
      expect(auth.onSessionExpired).not.toHaveBeenCalled()
    })

    it('ends the session when it cannot be renewed', async () => {
      mockFetch(expired)
      const client = createHttpClient(BASE)
      const auth = authHandlers({ refresh: vi.fn<AuthHandlers['refresh']>(async () => false) })
      client.useAuth(auth)

      const error = await caught(client.get('/exchange-rate'))

      expect(error).toMatchObject({ code: 'INVALID_ACCESS_TOKEN' })
      expect(auth.onSessionExpired).toHaveBeenCalledTimes(1)
    })

    it('ends the session if the renewed token is rejected too', async () => {
      const { requests } = mockFetch(expired)
      const client = createHttpClient(BASE)
      const auth = authHandlers()
      client.useAuth(auth)

      await caught(client.get('/exchange-rate'))

      expect(requests).toHaveLength(2)
      expect(auth.onSessionExpired).toHaveBeenCalledTimes(1)
    })

    it('keeps the session when the renewal fails for lack of connection', async () => {
      mockFetch(expired)
      const client = createHttpClient(BASE)
      const auth = authHandlers({
        refresh: vi.fn<AuthHandlers['refresh']>().mockRejectedValue(ApiError.network()),
      })
      client.useAuth(auth)

      const error = await caught(client.get('/exchange-rate'))

      expect(error).toMatchObject({ code: NETWORK_ERROR })
      expect(auth.onSessionExpired).not.toHaveBeenCalled()
    })

    it('does not try to renew for other 401 errors', async () => {
      mockFetch(() => apiError(401, 'INVALID_CREDENTIALS', 'Email o contraseña incorrectos'))
      const client = createHttpClient(BASE)
      const auth = authHandlers()
      client.useAuth(auth)

      const error = await caught(client.get('/exchange-rate'))

      expect(error).toMatchObject({ code: 'INVALID_CREDENTIALS' })
      expect(auth.refresh).not.toHaveBeenCalled()
    })

    it('does not try to renew requests that opted out of authentication', async () => {
      mockFetch(expired)
      const client = createHttpClient(BASE)
      const auth = authHandlers()
      client.useAuth(auth)

      await caught(client.post('/auth/refresh', { auth: false }))

      expect(auth.refresh).not.toHaveBeenCalled()
    })
  })
})
