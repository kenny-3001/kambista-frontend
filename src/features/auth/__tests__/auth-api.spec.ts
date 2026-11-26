import { afterEach, describe, expect, it, vi } from 'vitest'

import { json, mockFetch } from '@/__tests__/fake-fetch'
import { createHttpClient } from '@/shared/api/http-client'

import { createAuthApi } from '../api/auth-api'

const usuario = { id: 'u1', nombre: 'Juan Pérez', email: 'juan@example.com', rol: 'user' }

describe('authApi', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('registers with the field names of the statement and returns the user', async () => {
    const { requests } = mockFetch(() => json(201, { usuario }))
    const client = createHttpClient('http://api.test/v1')
    client.useAuth({
      getAccessToken: () => 'should-not-be-sent',
      refresh: async () => true,
      onSessionExpired: () => {},
    })

    const user = await createAuthApi(client).register({
      nombre: 'Juan Pérez',
      email: 'juan@example.com',
      password: 'MiClave2024',
    })

    expect(user).toEqual(usuario)
    expect(requests[0]).toMatchObject({
      method: 'POST',
      body: { nombre: 'Juan Pérez', email: 'juan@example.com', password: 'MiClave2024' },
    })
    expect(requests[0]?.url.pathname).toBe('/v1/auth/register')
    expect(requests[0]?.headers.has('Authorization')).toBe(false)
  })
})
