import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { apiError, json, mockApi, type RecordedRequest } from '@/__tests__/fake-fetch'
import { apiSession, renderApp } from '@/__tests__/render-app'

import { EXCHANGE_MESSAGES } from '../validation'

const RATE = {
  compra: 3.49,
  venta: 3.496,
  origen: 'SUNAT',
  moneda: 'USD',
  fecha: '2026-11-26',
  actualizadoEn: '2026-11-26T13:00:00.000Z',
}

type Handler = (request: RecordedRequest) => Response | Promise<Response>

/** Opens the exchange page logged in, with the API answering as given. */
async function renderExchange(overrides: { rate?: Handler; transactions?: Handler } = {}) {
  const api = mockApi({
    'POST /auth/login': () => json(200, apiSession()),
    'GET /exchange-rate': overrides.rate ?? (() => json(200, RATE)),
    'POST /transactions':
      overrides.transactions ??
      (({ body }) => {
        const { monedaOrigen, monedaDestino, monto } = body as {
          monedaOrigen: string
          monedaDestino: string
          monto: number
        }
        return json(201, {
          id: 'tx-1',
          monedaOrigen,
          monedaDestino,
          monto,
          montoCambiado: 349.6,
          tipoCambio: 3.496,
          fecha: '2026-11-26T13:12:00.000Z',
        })
      }),
  })
  const app = await renderApp('/login')
  await app.session.login('juan@example.com', 'MiClave2024')
  await app.goTo('/cambiar')
  return { ...app, requests: api.requests }
}

type Wrapper = Awaited<ReturnType<typeof renderExchange>>['wrapper']

const amountInput = (wrapper: Wrapper) => wrapper.get('#exchange-amount')
const submit = async (wrapper: Wrapper) => {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}
const transactionRequests = (requests: RecordedRequest[]) =>
  requests.filter((r) => r.url.pathname.endsWith('/transactions'))

describe('ExchangeView', () => {
  enableAutoUnmount(afterEach)

  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows the SUNAT rate in force', async () => {
    const { wrapper } = await renderExchange()

    const card = wrapper.get('[aria-labelledby="rate-title"]').text()
    expect(card).toContain('Compra')
    expect(card).toContain('3.490')
    expect(card).toContain('3.496')
    expect(card).toContain('Fecha SUNAT 26/11/2026')
    expect(document.title).toBe('Cambiar divisas · Kambista')
  })

  it('has the three fields of the statement, labelled', async () => {
    const { wrapper } = await renderExchange()

    expect(wrapper.get('label[for="exchange-amount"]').text()).toBe('Monto a cambiar')
    expect(wrapper.get('label[for="exchange-from"]').text()).toBe('Moneda que envías')
    expect(wrapper.get('label[for="exchange-to"]').text()).toBe('Moneda que recibes')
  })

  it('estimates the result with the same calculation as the API', async () => {
    const { wrapper } = await renderExchange()

    await amountInput(wrapper).setValue('100')

    expect(wrapper.get('output').text()).toBe('349.60')
    expect(wrapper.get('dl').text()).toContain('Venta 3.496')
    expect(wrapper.get('dl').text()).toContain('100.00 × 3.496')
  })

  it('uses the buy price after swapping the currencies', async () => {
    const { wrapper } = await renderExchange()

    await wrapper.get('button[aria-label="Invertir monedas"]').trigger('click')
    await amountInput(wrapper).setValue('500')

    expect((wrapper.get('#exchange-from').element as HTMLSelectElement).value).toBe('PEN')
    expect((wrapper.get('#exchange-to').element as HTMLSelectElement).value).toBe('USD')
    expect(wrapper.get('output').text()).toBe('143.27')
    expect(wrapper.get('dl').text()).toContain('500.00 ÷ 3.490')
  })

  it('lets the user pick each currency', async () => {
    const { wrapper, requests } = await renderExchange()

    await wrapper.get('#exchange-from').setValue('PEN')
    await wrapper.get('#exchange-to').setValue('USD')
    await amountInput(wrapper).setValue('500')
    await submit(wrapper)

    expect(transactionRequests(requests)[0]?.body).toEqual({
      monedaOrigen: 'PEN',
      monedaDestino: 'USD',
      monto: 500,
    })
  })

  describe('validations of the statement, before calling the API', () => {
    it('does not accept an empty amount', async () => {
      const { wrapper, requests } = await renderExchange()

      await submit(wrapper)

      expect(wrapper.get('#exchange-amount-error').text()).toBe(EXCHANGE_MESSAGES.amountRequired)
      expect(document.activeElement?.id).toBe('exchange-amount')
      expect(transactionRequests(requests)).toHaveLength(0)
    })

    it('does not accept the same currency on both sides', async () => {
      const { wrapper, requests } = await renderExchange()

      await amountInput(wrapper).setValue('100')
      await wrapper.get('#exchange-to').setValue('USD')
      await submit(wrapper)

      expect(wrapper.get('#exchange-to-error').text()).toBe(EXCHANGE_MESSAGES.sameCurrency)
      expect(wrapper.get('#exchange-to').attributes('aria-invalid')).toBe('true')
      expect(wrapper.get('output').text()).toBe('—')
      expect(transactionRequests(requests)).toHaveLength(0)
    })

    it('accepts at most 2 decimals', async () => {
      const { wrapper, requests } = await renderExchange()

      await amountInput(wrapper).setValue('100.555')
      await submit(wrapper)

      expect(wrapper.get('#exchange-amount-error').text()).toBe(
        EXCHANGE_MESSAGES.amountTooManyDecimals,
      )
      expect(transactionRequests(requests)).toHaveLength(0)
    })

    it('accepts at most 9,999,999.99', async () => {
      const { wrapper } = await renderExchange()

      await amountInput(wrapper).setValue('10000000')
      await submit(wrapper)

      expect(wrapper.get('#exchange-amount-error').text()).toBe(EXCHANGE_MESSAGES.amountTooLarge)
    })

    it('shows every problem at once and clears each one as it is fixed', async () => {
      const { wrapper } = await renderExchange()

      await amountInput(wrapper).setValue('100.555')
      await wrapper.get('#exchange-to').setValue('USD')
      await submit(wrapper)
      expect(wrapper.find('#exchange-amount-error').exists()).toBe(true)
      expect(wrapper.find('#exchange-to-error').exists()).toBe(true)

      await amountInput(wrapper).setValue('100.55')
      expect(wrapper.find('#exchange-amount-error').exists()).toBe(false)
      await wrapper.get('#exchange-to').setValue('PEN')
      expect(wrapper.find('#exchange-to-error').exists()).toBe(false)
    })
  })

  it('registers the operation and shows what the server answered', async () => {
    const { wrapper, requests } = await renderExchange()

    await amountInput(wrapper).setValue('100')
    await submit(wrapper)

    expect(transactionRequests(requests)[0]?.body).toEqual({
      monedaOrigen: 'USD',
      monedaDestino: 'PEN',
      monto: 100,
    })
    const result = wrapper.get('[aria-labelledby="last-operation-title"]')
    expect(result.attributes('role')).toBe('status')
    expect(result.text()).toContain('$ 100.00 → S/ 349.60')
    expect(result.text()).toContain('Tipo de cambio 3.496 · 26/11/2026 · 08:12')
    // Ready for the next one: amount cleared, currencies kept, no errors.
    expect((amountInput(wrapper).element as HTMLInputElement).value).toBe('')
    expect(wrapper.find('#exchange-amount-error').exists()).toBe(false)
  })

  describe('brings the confirmation into view, below the form on phones', () => {
    const scrollIntoView = vi.fn<(options?: ScrollIntoViewOptions) => void>()

    beforeEach(() => {
      // jsdom does not lay out the page, so it has no scrolling to offer.
      Element.prototype.scrollIntoView = scrollIntoView
      scrollIntoView.mockClear()
    })

    afterEach(() => {
      delete (Element.prototype as Partial<Element>).scrollIntoView
    })

    it('scrolling just enough, smoothly', async () => {
      const { wrapper } = await renderExchange()

      await amountInput(wrapper).setValue('100')
      await submit(wrapper)

      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' })
      expect(scrollIntoView.mock.contexts[0]).toBe(
        wrapper.get('[aria-labelledby="last-operation-title"]').element,
      )
    })

    it('without animation when the user prefers reduced motion', async () => {
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
      }))
      const { wrapper } = await renderExchange()

      await amountInput(wrapper).setValue('100')
      await submit(wrapper)

      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'auto' })
    })
  })

  it('sends a comma decimal as a number', async () => {
    const { wrapper, requests } = await renderExchange()

    await amountInput(wrapper).setValue('100,50')
    await submit(wrapper)

    expect(transactionRequests(requests)[0]?.body).toMatchObject({ monto: 100.5 })
  })

  it('blocks a second submission while registering', async () => {
    let answer: (response: Response) => void = () => {}
    const { wrapper } = await renderExchange({
      transactions: () =>
        new Promise<Response>((resolve) => {
          answer = resolve
        }),
    })

    await amountInput(wrapper).setValue('100')
    await wrapper.get('form').trigger('submit')

    const button = wrapper.get('button[type="submit"]')
    expect(button.text()).toBe('Registrando…')
    expect(button.attributes()).toHaveProperty('disabled')
    answer(apiError(400, 'INVALID_AMOUNT', 'x'))
    await flushPromises()
  })

  describe('answers of the API', () => {
    it.each([
      [
        'SAME_CURRENCY',
        'exchange-to-error',
        'La moneda de origen y la de destino no pueden ser iguales',
      ],
      [
        'INVALID_AMOUNT',
        'exchange-amount-error',
        'El monto es demasiado pequeño para realizar el cambio',
      ],
    ])('shows %s on its field', async (code, errorId, message) => {
      const { wrapper } = await renderExchange({
        transactions: () => apiError(400, code, message),
      })

      await amountInput(wrapper).setValue('100')
      await submit(wrapper)

      expect(wrapper.get(`#${errorId}`).text()).toBe(message)
    })

    it('shows the field errors of a validation answer', async () => {
      const { wrapper } = await renderExchange({
        transactions: () =>
          json(400, {
            statusCode: 400,
            error: 'VALIDATION_ERROR',
            message: 'El monto admite como máximo 2 decimales',
            details: [{ field: 'monto', message: 'El monto admite como máximo 2 decimales' }],
          }),
      })

      await amountInput(wrapper).setValue('100')
      await submit(wrapper)

      expect(wrapper.get('#exchange-amount-error').text()).toBe(
        'El monto admite como máximo 2 decimales',
      )
    })

    it('shows a rejected source currency on its own field', async () => {
      const { wrapper } = await renderExchange({
        transactions: () =>
          json(400, {
            statusCode: 400,
            error: 'VALIDATION_ERROR',
            message: 'La moneda de origen debe ser USD o PEN',
            details: [{ field: 'monedaOrigen', message: 'La moneda de origen debe ser USD o PEN' }],
          }),
      })

      await amountInput(wrapper).setValue('100')
      await submit(wrapper)

      expect(wrapper.get('#exchange-from-error').text()).toBe(
        'La moneda de origen debe ser USD o PEN',
      )
      expect(wrapper.get('#exchange-from').attributes()).toMatchObject({
        'aria-invalid': 'true',
        'aria-describedby': 'exchange-from-error',
      })
      expect(document.activeElement?.id).toBe('exchange-from')
    })

    it('explains, as a notice, that there is no rate yet', async () => {
      const message =
        'No hay un tipo de cambio registrado todavía. Intenta nuevamente en unos segundos.'
      const { wrapper } = await renderExchange({
        transactions: () => apiError(503, 'EXCHANGE_RATE_NOT_AVAILABLE', message),
      })

      await amountInput(wrapper).setValue('100')
      await submit(wrapper)

      expect(wrapper.get('form').element.parentElement?.textContent).toContain(message)
      expect(wrapper.find('[aria-labelledby="exchange-form-title"] [role="status"]').text()).toBe(
        message,
      )
    })
  })

  describe('rate card states', () => {
    it('shows placeholders while the rate loads', async () => {
      const { wrapper } = await renderExchange({ rate: () => new Promise<Response>(() => {}) })

      expect(wrapper.get('[aria-busy="true"]').text()).toBe('Cargando el tipo de cambio…')
    })

    it('offers to retry when the rate cannot be loaded', async () => {
      let available = false
      const { wrapper } = await renderExchange({
        rate: () =>
          available
            ? json(200, RATE)
            : apiError(503, 'EXCHANGE_RATE_NOT_AVAILABLE', 'No hay un tipo de cambio todavía.'),
      })
      const card = () => wrapper.get('[aria-labelledby="rate-title"]')

      expect(card().get('[role="status"]').text()).toBe('No hay un tipo de cambio todavía.')

      available = true
      await card().get('button').trigger('click')
      await flushPromises()

      expect(card().text()).toContain('3.496')
    })
  })
})
