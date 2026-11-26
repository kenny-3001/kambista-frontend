import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'

import { ApiError } from '@/shared/api/api-error'

import type { HistoryApi, HistoryPage } from '../api/history-api'
import { useHistory } from '../composables/use-history'
import type { HistoryQuery } from '../history-query'

const TX = {
  id: 'tx-1',
  monedaOrigen: 'USD' as const,
  monedaDestino: 'PEN' as const,
  monto: 100,
  montoCambiado: 349.6,
  tipoCambio: 3.496,
  fecha: '2026-11-26T13:12:00.000Z',
}

function setup(getHistory: HistoryApi['getHistory']) {
  const api = { getHistory: vi.fn<HistoryApi['getHistory']>(getHistory) }
  const query = ref<HistoryQuery>({
    startDate: '2026-11-20',
    endDate: '2026-11-26',
    userId: '',
    page: 1,
  })
  let state!: ReturnType<typeof useHistory>
  const wrapper = mount(
    defineComponent({
      setup() {
        state = useHistory(() => query.value, api)
        return () => null
      },
    }),
  )
  return { api, query, state, wrapper }
}

const abortable = (pending: ((page: HistoryPage) => void)[]) =>
  ((_request, signal) =>
    new Promise((resolve, reject) => {
      pending.push(resolve)
      signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
    })) satisfies HistoryApi['getHistory']

describe('useHistory', () => {
  it('asks the API for one page of the query, own history without userId', async () => {
    const { api, state } = setup(async () => ({ items: [TX], total: 1 }))
    await flushPromises()

    expect(api.getHistory).toHaveBeenCalledWith(
      { startDate: '2026-11-20', endDate: '2026-11-26', userId: undefined, page: 1, limit: 10 },
      expect.any(AbortSignal),
    )
    expect(state.items.value).toEqual([TX])
    expect(state.total.value).toBe(1)
    expect(state.loading.value).toBe(false)
  })

  it('loads again when the query changes, cancelling the older request', async () => {
    const pending: ((page: HistoryPage) => void)[] = []
    const { api, query, state } = setup(abortable(pending))

    query.value = { ...query.value, page: 2 }
    await flushPromises()

    expect(api.getHistory).toHaveBeenCalledTimes(2)
    expect(api.getHistory.mock.calls[0]?.[1]?.aborted).toBe(true)
    // The cancelled request must not end the loading state of the new one.
    expect(state.loading.value).toBe(true)

    pending[1]?.({ items: [TX], total: 11 })
    await flushPromises()
    expect(state.loading.value).toBe(false)
    expect(state.total.value).toBe(11)
  })

  it('ignores an older request that fails after a newer one answered', async () => {
    const answers: { resolve: (page: HistoryPage) => void; reject: (error: unknown) => void }[] = []
    const { query, state } = setup(
      () => new Promise((resolve, reject) => answers.push({ resolve, reject })),
    )

    query.value = { ...query.value, page: 2 }
    await flushPromises()
    answers[1]?.resolve({ items: [TX], total: 11 })
    await flushPromises()
    // The first request was not cancelled in time and fails late.
    answers[0]?.reject(ApiError.unexpected(200))
    await flushPromises()

    expect(state.problem.value).toBeNull()
    expect(state.items.value).toEqual([TX])
  })

  it('ignores an older request that answers after a newer one', async () => {
    const answers: ((page: HistoryPage) => void)[] = []
    const { query, state } = setup(() => new Promise((resolve) => answers.push(resolve)))

    query.value = { ...query.value, page: 2 }
    await flushPromises()
    answers[1]?.({ items: [TX], total: 11 })
    await flushPromises()
    answers[0]?.({ items: [], total: 0 })
    await flushPromises()

    expect(state.items.value).toEqual([TX])
    expect(state.total.value).toBe(11)
  })

  it('does not reload for a query that asks for the same thing', async () => {
    const { api, query } = setup(async () => ({ items: [], total: 0 }))
    await flushPromises()

    query.value = { ...query.value }
    await flushPromises()

    expect(api.getHistory).toHaveBeenCalledTimes(1)
  })

  it('clears the rows of the previous query when the new one fails', async () => {
    let fail = false
    const { query, state } = setup(async () => {
      if (fail) throw ApiError.network()
      return { items: [TX], total: 1 }
    })
    await flushPromises()

    fail = true
    query.value = { ...query.value, startDate: '2026-11-01' }
    await flushPromises()

    expect(state.items.value).toEqual([])
    expect(state.total.value).toBe(0)
    expect(state.problem.value).toEqual({
      tone: 'error',
      message: ApiError.network().message,
    })
  })

  it('cancels the request in flight when the page is left', async () => {
    const pending: ((page: HistoryPage) => void)[] = []
    const { api, wrapper } = setup(abortable(pending))

    wrapper.unmount()

    expect(api.getHistory.mock.calls[0]?.[1]?.aborted).toBe(true)
  })
})
