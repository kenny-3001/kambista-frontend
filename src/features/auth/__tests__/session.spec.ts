import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { apiError, json, mockFetch, type RecordedRequest } from '@/__tests__/fake-fetch'
import { ApiError, NETWORK_ERROR } from '@/shared/api/api-error'
import { http } from '@/shared/api/http'

import { connectSession } from '../connect-session'
import { REFRESH_LOCK } from '../refresh-lock'
import { refreshTokenStorage } from '../refresh-token-storage'
import { useSessionStore } from '../stores/session'

const USER = { id: 'u1', nombre: 'Juan Pérez', email: 'juan@example.com', rol: 'user' }
const OTHER_USER = { id: 'u2', nombre: 'Ana Ríos', email: 'ana@example.com', rol: 'user' }
const PASSWORD = 'MiClave2024'

/**
 * Behaves like the real API for the session: refresh tokens rotate and work
 * once, access tokens can be expired on demand.
 */
function fakeBackend() {
  let issued = 0
  /** Valid refresh tokens, with the user each one belongs to. */
  const refreshTokens = new Map<string, typeof USER>()
  const accessTokens = new Set<string>()
  const refreshCalls: string[] = []
  /** While set, refresh answers wait until the test releases them. */
  let held: Promise<void> | null = null

  const newSession = (usuario: typeof USER) => {
    issued += 1
    const session = {
      access_token: `access-${issued}`,
      refresh_token: `refresh-${issued}`,
      usuario,
    }
    refreshTokens.set(session.refresh_token, usuario)
    accessTokens.add(session.access_token)
    return session
  }

  const handle = async ({ method, url, headers, body }: RecordedRequest) => {
    const route = `${method} ${url.pathname.replace('/v1', '')}`
    const token = (body as { refresh_token?: string } | undefined)?.refresh_token ?? ''

    switch (route) {
      case 'POST /auth/login': {
        const { email, password } = body as { email: string; password: string }
        return password === PASSWORD
          ? json(200, newSession(email === OTHER_USER.email ? OTHER_USER : USER))
          : apiError(401, 'INVALID_CREDENTIALS', 'Email o contraseña incorrectos')
      }
      case 'POST /auth/refresh': {
        refreshCalls.push(token)
        // The server rotates right away; the answer arrives a little later.
        const owner = refreshTokens.get(token)
        refreshTokens.delete(token)
        const answer = owner
          ? json(200, newSession(owner))
          : apiError(401, 'INVALID_REFRESH_TOKEN', 'La sesión expiró o no es válida.')
        await (held ?? new Promise((resolve) => setTimeout(resolve, 10)))
        return answer
      }
      case 'POST /auth/logout':
        refreshTokens.delete(token)
        return new Response(null, { status: 204 })
      case 'GET /exchange-rate': {
        const access = headers.get('Authorization')?.replace('Bearer ', '') ?? ''
        return accessTokens.has(access)
          ? json(200, { venta: 3.496 })
          : apiError(401, 'INVALID_ACCESS_TOKEN', 'El token de acceso es inválido o ha expirado')
      }
      default:
        return apiError(404, 'ROUTE_NOT_FOUND', 'Ruta no encontrada')
    }
  }

  return {
    ...mockFetch(handle),
    refreshCalls,
    expireAccessTokens: () => accessTokens.clear(),
    revokeRefreshTokens: () => refreshTokens.clear(),
    /** Holds refresh answers; call the returned function to release them. */
    holdRefreshes: () => {
      let release = () => {}
      held = new Promise<void>((resolve) => {
        release = resolve
      })
      return () => {
        held = null
        release()
      }
    },
  }
}

function setup() {
  setActivePinia(createPinia())
  const session = useSessionStore()
  connectSession(http, session)
  return session
}

describe('session', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  describe('login', () => {
    it('keeps the access token in memory and only the refresh token (and its user) in storage', async () => {
      fakeBackend()
      const session = setup()

      await session.login('juan@example.com', PASSWORD)

      expect(session.isAuthenticated).toBe(true)
      expect(session.user).toEqual({
        id: 'u1',
        name: 'Juan Pérez',
        email: 'juan@example.com',
        role: 'user',
      })
      expect(session.isAdmin).toBe(false)
      expect(session.accessToken).toBe('access-1')
      expect({ ...localStorage }).toEqual({
        [refreshTokenStorage.key]: 'refresh-1',
        [refreshTokenStorage.ownerKey]: 'u1',
      })
    })

    it('stays logged out and reports the error for wrong credentials', async () => {
      fakeBackend()
      const session = setup()

      await expect(session.login('juan@example.com', 'mala')).rejects.toMatchObject({
        code: 'INVALID_CREDENTIALS',
      })
      expect(session.isAuthenticated).toBe(false)
      expect(refreshTokenStorage.get()).toBeNull()
    })
  })

  describe('restore after a reload', () => {
    it('resumes the session with the stored refresh token', async () => {
      const backend = fakeBackend()
      await setup().login('juan@example.com', PASSWORD)

      // A new page load: memory is empty, storage is not.
      const reloaded = setup()
      await reloaded.restore()

      expect(reloaded.isAuthenticated).toBe(true)
      expect(reloaded.accessToken).toBe('access-2')
      expect(backend.refreshCalls).toEqual(['refresh-1'])
    })

    it('runs once even if several navigations wait for it', async () => {
      const backend = fakeBackend()
      await setup().login('juan@example.com', PASSWORD)
      const reloaded = setup()

      await Promise.all([reloaded.restore(), reloaded.restore(), reloaded.restore()])

      expect(backend.refreshCalls).toHaveLength(1)
    })

    it('does nothing without a stored session', async () => {
      const { requests } = fakeBackend()
      const session = setup()

      await session.restore()

      expect(session.isAuthenticated).toBe(false)
      expect(requests).toHaveLength(0)
    })

    it('forgets a stored session the server no longer accepts, saying it expired', async () => {
      fakeBackend()
      refreshTokenStorage.set('revoked-token', 'u1')
      const session = setup()

      await session.restore()

      expect(session.isAuthenticated).toBe(false)
      expect(session.sessionExpired).toBe(true)
      expect(refreshTokenStorage.get()).toBeNull()
    })

    it('keeps the stored session when the server cannot be reached', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')),
      )
      refreshTokenStorage.set('refresh-1', 'u1')
      const session = setup()

      await session.restore()

      expect(session.isAuthenticated).toBe(false)
      expect(refreshTokenStorage.get()).toBe('refresh-1')
    })
  })

  describe('expired access token', () => {
    it('renews once for simultaneous requests and completes all of them', async () => {
      const backend = fakeBackend()
      const session = setup()
      await session.login('juan@example.com', PASSWORD)
      backend.expireAccessTokens()

      const results = await Promise.all([
        http.get('/exchange-rate'),
        http.get('/exchange-rate'),
        http.get('/exchange-rate'),
      ])

      expect(results.map((r) => r.data)).toEqual([
        { venta: 3.496 },
        { venta: 3.496 },
        { venta: 3.496 },
      ])
      // One renewal: a second one would reuse the token and close the session.
      expect(backend.refreshCalls).toEqual(['refresh-1'])
      expect(refreshTokenStorage.get()).toBe('refresh-2')
      expect(session.isAuthenticated).toBe(true)
    })

    it('ends the session and says why when it cannot be renewed', async () => {
      const backend = fakeBackend()
      const session = setup()
      await session.login('juan@example.com', PASSWORD)
      backend.expireAccessTokens()
      backend.revokeRefreshTokens()

      await expect(http.get('/exchange-rate')).rejects.toBeInstanceOf(ApiError)

      expect(session.isAuthenticated).toBe(false)
      expect(session.sessionExpired).toBe(true)
      expect(refreshTokenStorage.get()).toBeNull()
    })

    it('keeps the session when the renewal fails for lack of connection', async () => {
      const backend = fakeBackend()
      const session = setup()
      await session.login('juan@example.com', PASSWORD)
      backend.expireAccessTokens()
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')),
      )

      await expect(http.get('/exchange-rate')).rejects.toMatchObject({ code: NETWORK_ERROR })

      expect(session.sessionExpired).toBe(false)
      expect(refreshTokenStorage.get()).toBe('refresh-1')
    })

    it('renews with the latest token, even if another tab rotated it', async () => {
      const backend = fakeBackend()
      const session = setup()
      await session.login('juan@example.com', PASSWORD)
      // Another tab renewed meanwhile and stored the new token.
      const otherTab = setup()
      await otherTab.refresh()

      await expect(session.refresh()).resolves.toBe(true)

      expect(backend.refreshCalls).toEqual(['refresh-1', 'refresh-2'])
    })

    it('cannot renew without a stored session', async () => {
      const { requests } = fakeBackend()
      const session = setup()

      await expect(session.refresh()).resolves.toBe(false)

      expect(session.isAuthenticated).toBe(false)
      expect(requests).toHaveLength(0)
    })

    it('does not bring the session back if the user logs out during a renewal', async () => {
      const backend = fakeBackend()
      const session = setup()
      await session.login('juan@example.com', PASSWORD)
      backend.expireAccessTokens()

      const release = backend.holdRefreshes()
      const pending = http.get('/exchange-rate')
      await vi.waitFor(() => expect(backend.refreshCalls).toHaveLength(1))
      await session.logout()
      release()

      await expect(pending).rejects.toMatchObject({ code: 'INVALID_ACCESS_TOKEN' })
      expect(session.isAuthenticated).toBe(false)
      expect(session.sessionExpired).toBe(false)
      expect(refreshTokenStorage.get()).toBeNull()
      // The session the late renewal obtained is closed on the server too.
      await vi.waitFor(() =>
        expect(backend.requests.map((r) => r.body)).toContainEqual({ refresh_token: 'refresh-2' }),
      )
    })

    it('keeps a new login over a renewal of the previous session', async () => {
      const backend = fakeBackend()
      const session = setup()
      await session.login('juan@example.com', PASSWORD)
      backend.expireAccessTokens()

      const release = backend.holdRefreshes()
      const pending = http.get('/exchange-rate')
      await vi.waitFor(() => expect(backend.refreshCalls).toHaveLength(1))
      await session.login('juan@example.com', PASSWORD)
      release()

      await expect(pending).resolves.toMatchObject({ data: { venta: 3.496 } })
      // Session 2 came from the late renewal; session 3 from the new login.
      expect(session.accessToken).toBe('access-3')
      expect(refreshTokenStorage.get()).toBe('refresh-3')
      await vi.waitFor(() =>
        expect(backend.requests.map((r) => r.body)).toContainEqual({ refresh_token: 'refresh-2' }),
      )
    })

    it('does not call it an expired session when another tab logged out', async () => {
      const backend = fakeBackend()
      const session = setup()
      await session.login('juan@example.com', PASSWORD)
      backend.expireAccessTokens()
      localStorage.removeItem(refreshTokenStorage.key)

      await expect(http.get('/exchange-rate')).rejects.toBeInstanceOf(ApiError)

      expect(session.isAuthenticated).toBe(false)
      expect(session.sessionExpired).toBe(false)
    })

    it('ignores an expiry notice once the session was closed here', async () => {
      fakeBackend()
      const session = setup()
      await session.login('juan@example.com', PASSWORD)
      await session.logout()

      session.expire()

      expect(session.sessionExpired).toBe(false)
    })

    it('holds a lock shared by every tab while renewing', async () => {
      fakeBackend()
      const request = vi.fn<(name: string, task: () => Promise<unknown>) => Promise<unknown>>(
        (_name, task) => task(),
      )
      vi.stubGlobal('navigator', { locks: { request } })
      const session = setup()
      await session.login('juan@example.com', PASSWORD)

      await session.refresh()

      expect(request).toHaveBeenCalledWith(REFRESH_LOCK, expect.any(Function))
    })
  })

  describe('another account in another tab', () => {
    /** Tab A logged in as Juan, then tab B as Ana: the storage is Ana's. */
    async function twoAccounts() {
      const backend = fakeBackend()
      const tabA = setup()
      const target = new EventTarget() as Window
      tabA.syncAcrossTabs(target)
      await tabA.login('juan@example.com', PASSWORD)
      const tabB = setup()
      await tabB.login('ana@example.com', PASSWORD)
      return { backend, tabA, tabB, target }
    }

    const exchangeRateCalls = (requests: RecordedRequest[]) =>
      requests.filter((r) => r.url.pathname.endsWith('/exchange-rate'))

    it('ends the session of this tab, saying why, and keeps the other one', async () => {
      const { tabA, target } = await twoAccounts()

      target.dispatchEvent(new StorageEvent('storage', { key: refreshTokenStorage.ownerKey }))

      expect(tabA.isAuthenticated).toBe(false)
      expect(tabA.replacedByOtherAccount).toBe(true)
      expect(tabA.sessionExpired).toBe(false)
      expect(refreshTokenStorage.get()).toBe('refresh-2')
      expect(refreshTokenStorage.owner()).toBe('u2')
    })

    it("never sends a request again in the other account's name", async () => {
      const { backend, tabA, tabB } = await twoAccounts()
      // The storage event has not arrived yet; Juan's access token expires.
      connectSession(http, tabA)
      backend.expireAccessTokens()

      await expect(http.get('/exchange-rate')).rejects.toMatchObject({
        code: 'INVALID_ACCESS_TOKEN',
      })

      // Not repeated with Ana's session.
      expect(exchangeRateCalls(backend.requests)).toHaveLength(1)
      expect(tabA.isAuthenticated).toBe(false)
      expect(tabA.replacedByOtherAccount).toBe(true)
      // Ana's session goes on with the token the renewal obtained.
      expect(refreshTokenStorage.get()).toBe('refresh-3')
      expect(refreshTokenStorage.owner()).toBe('u2')
      connectSession(http, tabB)
      await expect(tabB.refresh()).resolves.toBe(true)
      expect(tabB.user?.id).toBe('u2')
    })

    it("does not close the other account's session when logging out here", async () => {
      const { backend, tabA, tabB } = await twoAccounts()

      await tabA.logout()

      expect(tabA.isAuthenticated).toBe(false)
      expect(refreshTokenStorage.get()).toBe('refresh-2')
      expect(backend.requests.map((r) => r.body)).not.toContainEqual({
        refresh_token: 'refresh-2',
      })
      await expect(tabB.refresh()).resolves.toBe(true)
    })
  })

  describe('logout', () => {
    it('closes the session here and on the server', async () => {
      const backend = fakeBackend()
      const session = setup()
      await session.login('juan@example.com', PASSWORD)

      await session.logout()

      expect(session.isAuthenticated).toBe(false)
      expect(session.sessionExpired).toBe(false)
      expect(refreshTokenStorage.get()).toBeNull()
      expect(backend.requests[backend.requests.length - 1]).toMatchObject({
        method: 'POST',
        body: { refresh_token: 'refresh-1' },
      })
    })

    it('closes the session here even if the server cannot be reached', async () => {
      fakeBackend()
      const session = setup()
      await session.login('juan@example.com', PASSWORD)
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')),
      )

      await expect(session.logout()).resolves.toBeUndefined()

      expect(session.isAuthenticated).toBe(false)
      expect(refreshTokenStorage.get()).toBeNull()
    })

    it('closes the newest token when another tab is renewing the session', async () => {
      const backend = fakeBackend()
      // A lock shared by both tabs, run one task after the other like the browser's.
      let queue = Promise.resolve()
      vi.stubGlobal('navigator', {
        locks: {
          request: (_name: string, task: () => Promise<unknown>) => {
            const run = queue.then(task)
            queue = run.then(
              () => undefined,
              () => undefined,
            )
            return run
          },
        },
      })
      const tabA = setup()
      await tabA.login('juan@example.com', PASSWORD)
      const tabB = setup()
      await tabB.restore().catch(() => {})
      // Tab B starts renewing; tab A logs out while the answer is on its way.
      const release = backend.holdRefreshes()
      const renewing = tabB.refresh()
      await vi.waitFor(() => expect(backend.refreshCalls).toEqual(['refresh-1', 'refresh-2']))
      const loggingOut = tabA.logout()
      release()
      await renewing
      await loggingOut

      expect(refreshTokenStorage.get()).toBeNull()
      // The token tab B stored while tab A waited is the one closed.
      expect(backend.requests[backend.requests.length - 1]).toMatchObject({
        url: expect.objectContaining({ pathname: '/v1/auth/logout' }),
        body: { refresh_token: 'refresh-3' },
      })
    })

    it('follows a logout made in another tab', async () => {
      fakeBackend()
      const session = setup()
      const target = new EventTarget() as Window
      session.syncAcrossTabs(target)
      await session.login('juan@example.com', PASSWORD)

      // The other tab removed the token from the shared storage.
      localStorage.removeItem(refreshTokenStorage.key)
      target.dispatchEvent(new StorageEvent('storage', { key: refreshTokenStorage.key }))

      expect(session.isAuthenticated).toBe(false)
    })

    it('ignores storage changes that keep the session', async () => {
      fakeBackend()
      const session = setup()
      const target = new EventTarget() as Window
      session.syncAcrossTabs(target)
      await session.login('juan@example.com', PASSWORD)

      target.dispatchEvent(new StorageEvent('storage', { key: refreshTokenStorage.key }))

      expect(session.isAuthenticated).toBe(true)
    })
  })
})
