import { afterEach, describe, expect, it, vi } from 'vitest'

import { json, mockFetch } from '@/__tests__/fake-fetch'
import { createHttpClient } from '@/shared/api/http-client'

import { createUsersApi, USER_SEARCH_LIMIT } from '../api/users-api'

const ANA = { id: 'u2', nombre: 'Ana Torres', email: 'ana@example.com', rol: 'user' }

describe('usersApi.searchUsers', () => {
  const api = createUsersApi(createHttpClient('http://api.test/v1'))

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('asks for a short list matching the trimmed text', async () => {
    const { requests } = mockFetch(() => json(200, [ANA]))

    await expect(api.searchUsers('  ana ')).resolves.toEqual([ANA])

    expect(requests[0]!.url.pathname).toBe('/v1/users')
    expect(Object.fromEntries(requests[0]!.url.searchParams)).toEqual({
      search: 'ana',
      limit: String(USER_SEARCH_LIMIT),
    })
  })

  it('leaves the search out when the text is empty', async () => {
    const { requests } = mockFetch(() => json(200, []))

    await api.searchUsers('   ')

    expect(requests[0]!.url.searchParams.has('search')).toBe(false)
  })
})
