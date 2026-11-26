import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'

import { ApiError } from '@/shared/api/api-error'

import type { ExchangeApi, ExchangeRateDto } from '../api/exchange-api'
import { RATE_REFRESH_MS, useExchangeRate } from '../composables/use-exchange-rate'

const RATE: ExchangeRateDto = {
  compra: 3.49,
  venta: 3.496,
  origen: 'SUNAT',
  moneda: 'USD',
  fecha: '2026-11-26',
  actualizadoEn: '2026-11-26T13:00:00.000Z',
}

function setup(getCurrentRate: ExchangeApi['getCurrentRate']) {
  const api = {
    getCurrentRate: vi.fn<ExchangeApi['getCurrentRate']>(getCurrentRate),
    createTransaction: vi.fn<ExchangeApi['createTransaction']>(),
  }
  let state!: ReturnType<typeof useExchangeRate>
  const wrapper = mount(
    defineComponent({
      setup() {
        state = useExchangeRate(api as unknown as ExchangeApi)
        return () => null
      },
    }),
  )
  return { api, state, wrapper }
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('useExchangeRate', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    setHidden(false)
  })

  it('loads the rate when the page opens', async () => {
    const { state } = setup(async () => RATE)
    expect(state.loading.value).toBe(true)

    await flushPromises()

    expect(state.rate.value).toEqual(RATE)
    expect(state.loading.value).toBe(false)
    expect(state.problem.value).toBeNull()
  })

  it('refreshes it every 30 seconds, as often as the API stores a new one', async () => {
    const { api } = setup(async () => RATE)
    await flushPromises()

    await vi.advanceTimersByTimeAsync(RATE_REFRESH_MS)
    await vi.advanceTimersByTimeAsync(RATE_REFRESH_MS)

    expect(api.getCurrentRate).toHaveBeenCalledTimes(3)
  })

  it('pauses while the tab is hidden and catches up when it is shown', async () => {
    const { api } = setup(async () => RATE)
    await flushPromises()

    setHidden(true)
    await vi.advanceTimersByTimeAsync(RATE_REFRESH_MS * 3)
    expect(api.getCurrentRate).toHaveBeenCalledTimes(1)

    setHidden(false)
    await flushPromises()
    expect(api.getCurrentRate).toHaveBeenCalledTimes(2)
  })

  it('loads once and waits to be shown when opened in a background tab', async () => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    const { api } = setup(async () => RATE)
    await flushPromises()

    await vi.advanceTimersByTimeAsync(RATE_REFRESH_MS * 3)
    expect(api.getCurrentRate).toHaveBeenCalledTimes(1)

    setHidden(false)
    await vi.advanceTimersByTimeAsync(RATE_REFRESH_MS)
    expect(api.getCurrentRate).toHaveBeenCalledTimes(3)
  })

  it('stops refreshing when the page is left', async () => {
    const { api, wrapper } = setup(async () => RATE)
    await flushPromises()

    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(RATE_REFRESH_MS * 2)

    expect(api.getCurrentRate).toHaveBeenCalledTimes(1)
  })

  it('explains, as a notice, that there is no rate yet', async () => {
    const { state } = setup(async () => {
      throw new ApiError(
        503,
        'EXCHANGE_RATE_NOT_AVAILABLE',
        'No hay un tipo de cambio registrado todavía. Intenta nuevamente en unos segundos.',
      )
    })
    await flushPromises()

    expect(state.rate.value).toBeNull()
    expect(state.problem.value).toEqual({
      tone: 'warning',
      message: 'No hay un tipo de cambio registrado todavía. Intenta nuevamente en unos segundos.',
    })
  })

  it('keeps the last rate when an update fails, and says so', async () => {
    let fail = false
    const { state } = setup(async () => {
      if (fail) throw ApiError.network()
      return RATE
    })
    await flushPromises()

    fail = true
    await vi.advanceTimersByTimeAsync(RATE_REFRESH_MS)

    expect(state.rate.value).toEqual(RATE)
    expect(state.refreshFailed.value).toBe(true)
    expect(state.problem.value).toBeNull()

    fail = false
    await vi.advanceTimersByTimeAsync(RATE_REFRESH_MS)
    expect(state.refreshFailed.value).toBe(false)
  })

  it('can be retried by hand, showing that it is loading again', async () => {
    let fail = true
    const { state } = setup(async () => {
      if (fail) throw ApiError.network()
      return RATE
    })
    await flushPromises()
    expect(state.problem.value).not.toBeNull()

    fail = false
    const retry = state.reload()
    expect(state.loading.value).toBe(true)
    await retry

    expect(state.rate.value).toEqual(RATE)
    expect(state.problem.value).toBeNull()
  })

  it('keeps showing that it is loading while a newer request replaces an older one', async () => {
    const pending: ((rate: ExchangeRateDto) => void)[] = []
    const { state } = setup(
      (signal) =>
        new Promise((resolve, reject) => {
          pending.push(resolve)
          signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
        }),
    )

    const retry = state.reload()
    await flushPromises()

    expect(state.loading.value).toBe(true)
    pending[1]?.(RATE)
    await retry
    expect(state.loading.value).toBe(false)
    expect(state.rate.value).toEqual(RATE)
  })

  it('ignores an older request that fails after a newer one answered', async () => {
    const answers: { resolve: (rate: ExchangeRateDto) => void; reject: (e: unknown) => void }[] = []
    const { state } = setup(
      () => new Promise((resolve, reject) => answers.push({ resolve, reject })),
    )

    const retry = state.reload()
    answers[1]?.resolve(RATE)
    await retry
    answers[0]?.reject(ApiError.network())
    await flushPromises()

    expect(state.rate.value).toEqual(RATE)
    expect(state.refreshFailed.value).toBe(false)
  })

  it('keeps the newest rate when an older request answers late', async () => {
    const answers: ((rate: ExchangeRateDto) => void)[] = []
    const { state } = setup(() => new Promise((resolve) => answers.push(resolve)))
    const newer = { ...RATE, venta: 3.51, actualizadoEn: '2026-11-26T13:00:30.000Z' }

    const retry = state.reload()
    answers[1]?.(newer)
    await retry
    answers[0]?.(RATE)
    await flushPromises()

    expect(state.rate.value).toEqual(newer)
  })

  it('ignores a request it cancelled itself', async () => {
    const { state } = setup(
      (signal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
        }),
    )

    setHidden(true)
    await flushPromises()

    expect(state.problem.value).toBeNull()
  })
})
