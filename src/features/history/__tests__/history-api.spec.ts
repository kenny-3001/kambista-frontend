import { afterEach, describe, expect, it, vi } from 'vitest'

import { json, mockFetch } from '@/__tests__/fake-fetch'
import { createHttpClient } from '@/shared/api/http-client'

import { createHistoryApi } from '../api/history-api'

const TX = {
  id: 'tx-1',
  monedaOrigen: 'USD',
  monedaDestino: 'PEN',
  monto: 100,
  montoCambiado: 349.6,
  tipoCambio: 3.496,
  fecha: '2026-11-26T13:12:00.000Z',
}

const request = { startDate: '2026-11-20', endDate: '2026-11-26', page: 2, limit: 10 }

describe('historyApi.getHistory', () => {
  const api = createHistoryApi(createHttpClient('http://api.test/v1'))

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends the range and page, and reads the total from X-Total-Count', async () => {
    const { requests } = mockFetch(() => json(200, [TX], { 'X-Total-Count': '11' }))

    await expect(api.getHistory({ ...request, userId: 'u2' })).resolves.toEqual({
      items: [TX],
      total: 11,
    })
    expect(Object.fromEntries(requests[0]!.url.searchParams)).toEqual({
      startDate: '2026-11-20',
      endDate: '2026-11-26',
      userId: 'u2',
      page: '2',
      limit: '10',
    })
  })

  it.each([
    ['without the header', {}],
    ['with a header that is not a count', { 'X-Total-Count': 'abc' }],
  ])('counts the rows received %s', async (_label, headers) => {
    mockFetch(() => json(200, [TX], headers))

    await expect(api.getHistory(request)).resolves.toEqual({ items: [TX], total: 1 })
  })
})
