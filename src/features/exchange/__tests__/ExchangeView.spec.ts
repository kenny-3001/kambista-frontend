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
const receiveInput = (wrapper: Wrapper) => wrapper.get('#exchange-receive')
/** What the "Recibes" box shows: the reason when there is one, the amount, or "—" when empty. */
const estimate = (wrapper: Wrapper) =>
  wrapper.find('#exchange-receive-hint').exists()
    ? wrapper.get('#exchange-receive-hint').text()
    : (receiveInput(wrapper).element as HTMLInputElement).value || '—'
/** Picks a currency as a person does: opens the list and clicks the option. */
const pickCurrency = async (wrapper: Wrapper, id: string, currency: string) => {
  await wrapper.get(`#${id}`).trigger('click')
  await flushPromises()
  const option = wrapper
    .findAll(`#${id}-listbox [role="option"]`)
    .find((o) => o.text().includes(currency))
  await option!.trigger('click')
  await flushPromises()
}
const reviewPanel = (wrapper: Wrapper) => wrapper.find('[aria-labelledby="exchange-review-title"]')
/** Sends the form once: shows the errors, or the summary to confirm. */
const review = async (wrapper: Wrapper) => {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}
/** Sends the operation: past the summary when there is one. */
const submit = async (wrapper: Wrapper) => {
  await review(wrapper)
  if (reviewPanel(wrapper).exists()) await review(wrapper)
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

    expect(estimate(wrapper)).toBe('349.60')
    expect(wrapper.get('form dl').text()).toContain('Venta 3.496')
    expect(wrapper.get('form dl').text()).toContain('100.00 × 3.496')
  })

  it('uses the buy price after swapping the currencies', async () => {
    const { wrapper } = await renderExchange()

    await wrapper.get('button[aria-label="Invertir monedas"]').trigger('click')
    await amountInput(wrapper).setValue('500')

    expect(wrapper.get('#exchange-from').attributes('data-value')).toBe('PEN')
    expect(wrapper.get('#exchange-to').attributes('data-value')).toBe('USD')
    expect(estimate(wrapper)).toBe('143.27')
    expect(wrapper.get('form dl').text()).toContain('500.00 ÷ 3.490')
  })

  it('lets the user pick each currency', async () => {
    const { wrapper, requests } = await renderExchange()

    await pickCurrency(wrapper, 'exchange-from', 'PEN')
    await pickCurrency(wrapper, 'exchange-to', 'USD')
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
      await pickCurrency(wrapper, 'exchange-to', 'USD')
      await submit(wrapper)

      expect(wrapper.get('#exchange-to-error').text()).toBe(EXCHANGE_MESSAGES.sameCurrency)
      expect(wrapper.get('#exchange-to').attributes('aria-invalid')).toBe('true')
      expect(estimate(wrapper)).toBe('—')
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
      await pickCurrency(wrapper, 'exchange-to', 'USD')
      await submit(wrapper)
      expect(wrapper.find('#exchange-amount-error').exists()).toBe(true)
      expect(wrapper.find('#exchange-to-error').exists()).toBe(true)

      await amountInput(wrapper).setValue('100.55')
      expect(wrapper.find('#exchange-amount-error').exists()).toBe(false)
      await pickCurrency(wrapper, 'exchange-to', 'PEN')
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

  describe('asks to confirm before registering', () => {
    it('shows a summary first, without sending anything', async () => {
      const { wrapper, requests } = await renderExchange()

      await amountInput(wrapper).setValue('100')
      await review(wrapper)

      const summary = reviewPanel(wrapper)
      expect(summary.text()).toContain('Envías$ 100.00')
      expect(summary.text()).toContain('Recibes (estimado)S/ 349.60')
      expect(summary.text()).toContain('Tipo de cambioVenta 3.496')
      expect(document.activeElement?.id).toBe('exchange-review-title')
      expect(transactionRequests(requests)).toHaveLength(0)
    })

    it('offers to confirm or go back, each button with its icon', async () => {
      const { wrapper } = await renderExchange()

      await amountInput(wrapper).setValue('100')
      await review(wrapper)

      const buttons = reviewPanel(wrapper).findAll('button')
      expect(buttons.map((b) => b.text())).toEqual(['Editar', 'Confirmar cambio'])
      for (const b of buttons) {
        expect(b.get('svg').attributes('aria-hidden')).toBe('true')
      }
      // On phones the confirmation comes first, above "Editar".
      expect(buttons[1]!.classes()).toContain('order-1')
      expect(buttons[0]!.classes()).toContain('order-2')
    })

    it('asks for the rate again before registering, and registers when it did not change', async () => {
      const { wrapper, requests } = await renderExchange()
      const rateRequests = () => requests.filter((r) => r.url.pathname.endsWith('/exchange-rate'))

      await amountInput(wrapper).setValue('100')
      await review(wrapper)
      const before = rateRequests().length
      await review(wrapper)

      expect(rateRequests().length).toBe(before + 1)
      expect(transactionRequests(requests)).toHaveLength(1)
    })

    it('does not register with a rate that changed during the review: it shows it and asks again', async () => {
      let venta = 3.496
      const { wrapper, requests } = await renderExchange({
        rate: () => json(200, { ...RATE, venta }),
      })

      await amountInput(wrapper).setValue('100')
      await review(wrapper)
      venta = 3.51
      await review(wrapper)

      expect(transactionRequests(requests)).toHaveLength(0)
      const summary = reviewPanel(wrapper)
      expect(summary.get('[role="status"]').text()).toBe(
        'El tipo de cambio cambió de 3.496 a 3.510 mientras revisabas. Los montos ya están actualizados: revísalos y confirma de nuevo.',
      )
      expect(summary.text()).toContain('Recibes (estimado)S/ 351.00')
      expect(document.activeElement?.id).toBe('exchange-review-title')

      await review(wrapper)
      expect(transactionRequests(requests)).toHaveLength(1)
      expect(wrapper.find('[aria-labelledby="exchange-review-title"]').exists()).toBe(false)
    })

    it('does not register if the summary is left while the rate is checked', async () => {
      let answer: (response: Response) => void = () => {}
      let checking = false
      const { wrapper, requests } = await renderExchange({
        rate: () =>
          checking
            ? new Promise<Response>((resolve) => {
                answer = resolve
              })
            : json(200, RATE),
      })

      await amountInput(wrapper).setValue('100')
      await review(wrapper)
      checking = true
      await wrapper.get('form').trigger('submit')
      await reviewPanel(wrapper).trigger('keydown', { key: 'Escape' })
      answer(json(200, RATE))
      await flushPromises()

      expect(transactionRequests(requests)).toHaveLength(0)
      expect(reviewPanel(wrapper).exists()).toBe(false)
    })

    it('never registers without a rate on screen, and says why until it arrives', async () => {
      let available = false
      const { wrapper, requests } = await renderExchange({
        rate: () =>
          available
            ? json(200, RATE)
            : apiError(503, 'EXCHANGE_RATE_NOT_AVAILABLE', 'No hay un tipo de cambio todavía.'),
      })

      await amountInput(wrapper).setValue('100')
      await review(wrapper)

      expect(transactionRequests(requests)).toHaveLength(0)
      expect(reviewPanel(wrapper).exists()).toBe(false)
      expect(wrapper.get('[aria-labelledby="exchange-form-title"]').text()).toContain(
        'Todavía no tenemos el tipo de cambio, así que no podemos mostrarte el resumen.',
      )

      // "Reintentar" brings the rate: the notice goes away.
      available = true
      await wrapper.get('[aria-labelledby="rate-title"] button').trigger('click')
      await flushPromises()
      expect(wrapper.get('[aria-labelledby="exchange-form-title"]').text()).not.toContain(
        'Todavía no tenemos el tipo de cambio',
      )
    })

    it('keeps the summary while the operation is being registered, even with Escape', async () => {
      let answer: (response: Response) => void = () => {}
      const { wrapper, requests } = await renderExchange({
        transactions: () =>
          new Promise<Response>((resolve) => {
            answer = resolve
          }),
      })

      await amountInput(wrapper).setValue('100')
      await review(wrapper)
      await review(wrapper)
      expect(transactionRequests(requests)).toHaveLength(1)

      await reviewPanel(wrapper).trigger('keydown', { key: 'Escape' })
      expect(reviewPanel(wrapper).exists()).toBe(true)

      answer(
        json(201, {
          id: 'tx-1',
          monedaOrigen: 'USD',
          monedaDestino: 'PEN',
          monto: 100,
          montoCambiado: 349.6,
          tipoCambio: 3.496,
          fecha: '2026-11-26T13:12:00.000Z',
        }),
      )
      await flushPromises()
      expect(wrapper.get('[aria-labelledby="last-operation-title"]').text()).toContain(
        '$ 100.00 → S/ 349.60',
      )
    })

    it('registers only on the second step', async () => {
      const { wrapper, requests } = await renderExchange()

      await amountInput(wrapper).setValue('100')
      await review(wrapper)
      await review(wrapper)

      expect(transactionRequests(requests)).toHaveLength(1)
      expect(reviewPanel(wrapper).exists()).toBe(false)
      // Ready for the next operation.
      expect(document.activeElement?.id).toBe('exchange-amount')
    })

    it('goes back to the form with "Editar", keeping what was typed', async () => {
      const { wrapper, requests } = await renderExchange()

      await amountInput(wrapper).setValue('100')
      await review(wrapper)
      const edit = reviewPanel(wrapper)
        .findAll('button')
        .find((b) => b.text() === 'Editar')
      await edit!.trigger('click')
      await flushPromises()

      expect(reviewPanel(wrapper).exists()).toBe(false)
      expect(document.activeElement?.id).toBe('exchange-amount')
      expect((amountInput(wrapper).element as HTMLInputElement).value).toBe('100')
      expect(transactionRequests(requests)).toHaveLength(0)
    })

    it('goes back to the form with Escape', async () => {
      const { wrapper } = await renderExchange()

      await amountInput(wrapper).setValue('100')
      await review(wrapper)
      await reviewPanel(wrapper).trigger('keydown', { key: 'Escape' })
      await flushPromises()

      expect(reviewPanel(wrapper).exists()).toBe(false)
    })

    it('drops the summary when something changes, so it never shows stale amounts', async () => {
      const { wrapper } = await renderExchange()

      await amountInput(wrapper).setValue('100')
      await review(wrapper)
      await amountInput(wrapper).setValue('200')

      expect(reviewPanel(wrapper).exists()).toBe(false)
      expect(wrapper.get('button[type="submit"]').text()).toBe('Continuar')
    })
  })

  describe('explains a missing estimate where the estimate goes', () => {
    it.each([
      ['100.555', EXCHANGE_MESSAGES.amountTooManyDecimals],
      ['10000000', EXCHANGE_MESSAGES.amountTooLarge],
      ['1,500', EXCHANGE_MESSAGES.amountAmbiguousComma],
    ])('for %s', async (typed, message) => {
      const { wrapper } = await renderExchange()

      await amountInput(wrapper).setValue(typed)

      expect(estimate(wrapper)).toBe(message)
      // Not an error yet: nothing below the field, nothing marked invalid.
      expect(wrapper.find('#exchange-amount-error').exists()).toBe(false)
      expect(amountInput(wrapper).attributes('aria-invalid')).toBeUndefined()
    })

    it('for the same currency on both sides', async () => {
      const { wrapper } = await renderExchange()

      await amountInput(wrapper).setValue('100')
      await pickCurrency(wrapper, 'exchange-to', 'USD')

      expect(estimate(wrapper)).toBe('Elige monedas distintas')
    })

    it('but not for a zero that may still become 0.50', async () => {
      const { wrapper } = await renderExchange()

      await amountInput(wrapper).setValue('0')

      expect(estimate(wrapper)).toBe('—')
    })

    it('and leaves it to the field error once the form was sent', async () => {
      const { wrapper } = await renderExchange()

      await amountInput(wrapper).setValue('100.555')
      await submit(wrapper)

      expect(wrapper.get('#exchange-amount-error').text()).toBe(
        EXCHANGE_MESSAGES.amountTooManyDecimals,
      )
      expect(estimate(wrapper)).toBe('—')
    })
  })

  it('shows the amount with thousands separators once the field is left', async () => {
    const { wrapper, requests } = await renderExchange()
    const input = amountInput(wrapper)

    await input.trigger('focus')
    await input.setValue('1500.5')
    expect((input.element as HTMLInputElement).value).toBe('1500.5')

    await input.trigger('blur')
    expect((input.element as HTMLInputElement).value).toBe('1,500.50')

    await input.trigger('focus')
    expect((input.element as HTMLInputElement).value).toBe('1500.5')

    await submit(wrapper)
    expect(transactionRequests(requests)[0]?.body).toMatchObject({ monto: 1500.5 })
  })

  describe('also works the other way: what to receive gives what to send', () => {
    const sendValue = (wrapper: Wrapper) => (amountInput(wrapper).element as HTMLInputElement).value

    it('works out the amount to send and sends it', async () => {
      const { wrapper, requests } = await renderExchange()

      await receiveInput(wrapper).setValue('349.60')

      // 349.60 ÷ 3.496 (sell price, USD → PEN).
      expect(sendValue(wrapper)).toBe('100.00')
      expect(wrapper.get('form dl').text()).toContain('100.00 × 3.496')
      await submit(wrapper)
      expect(transactionRequests(requests)[0]?.body).toEqual({
        monedaOrigen: 'USD',
        monedaDestino: 'PEN',
        monto: 100,
      })
    })

    it('sends enough to receive at least what was asked, and says when it cannot be exact', async () => {
      const { wrapper } = await renderExchange()
      const receive = receiveInput(wrapper).element as HTMLInputElement

      // $ 0.28 gives S/ 0.98, short of S/ 1.00; $ 0.29 gives S/ 1.01.
      receive.focus()
      await receiveInput(wrapper).setValue('1')

      expect(sendValue(wrapper)).toBe('0.29')
      expect(wrapper.get('form dl').text()).toContain(
        'No se puede recibir exactamente S/ 1.00: con $ 0.29 recibirás S/ 1.01.',
      )
      // While typing it keeps what was typed; once left, it shows what will be received.
      expect(receive.value).toBe('1')
      receive.blur()
      await flushPromises()
      expect(receive.value).toBe('1.01')
    })

    it('multiplies by the buy price for PEN → USD, and follows a swap', async () => {
      const { wrapper } = await renderExchange()

      // S/ 100: $ 28.60 gives S/ 99.99, so $ 28.61 (S/ 100.02).
      await receiveInput(wrapper).setValue('100')
      expect(sendValue(wrapper)).toBe('28.61')

      // Now $ 100 are wanted: S/ 348.99 ÷ 3.490 = 99.997, which rounds to $ 100.00.
      await wrapper.get('button[aria-label="Invertir monedas"]').trigger('click')
      expect(sendValue(wrapper)).toBe('348.99')
    })

    it('says in the other box why it cannot work it out', async () => {
      const { wrapper } = await renderExchange()

      await receiveInput(wrapper).setValue('100.555')

      expect(sendValue(wrapper)).toBe('')
      expect(wrapper.get('#exchange-amount-hint').text()).toBe(
        'Lo que recibes admite como máximo 2 decimales',
      )
      expect(amountInput(wrapper).attributes('aria-describedby')).toBe('exchange-amount-hint')
    })

    it('lets the amount to send take over again when it is typed', async () => {
      const { wrapper } = await renderExchange()

      await receiveInput(wrapper).setValue('349.60')
      await amountInput(wrapper).setValue('200')

      expect(estimate(wrapper)).toBe('699.20')
    })

    it('only lets numbers in, and tells screen readers the amount worked out', async () => {
      const { wrapper } = await renderExchange()

      await receiveInput(wrapper).trigger('focus')
      await receiveInput(wrapper).setValue('S/ 349a.60')

      expect((receiveInput(wrapper).element as HTMLInputElement).value).toBe('349.60')
      expect(wrapper.get('p.sr-only[aria-live="polite"]').text()).toBe('Envías $ 100.00')
    })
  })

  it('only lets numbers into the amount, typed or pasted', async () => {
    const { wrapper, requests } = await renderExchange()
    const input = amountInput(wrapper)

    // While editing, the field shows exactly what it kept.
    await input.trigger('focus')
    await input.setValue('12a3b')
    expect((input.element as HTMLInputElement).value).toBe('123')

    await input.setValue('$ 1,500.50')
    expect((input.element as HTMLInputElement).value).toBe('1500.50')
    expect(estimate(wrapper)).toBe('5,245.75')

    await submit(wrapper)
    expect(transactionRequests(requests)[0]?.body).toMatchObject({ monto: 1500.5 })
  })

  it('selects the whole amount on entering the field, so typing replaces it', async () => {
    const { wrapper } = await renderExchange()
    const input = amountInput(wrapper)
    const field = input.element as HTMLInputElement

    await input.setValue('1500.5')
    expect(field.value).toBe('1,500.50')

    field.focus()
    await flushPromises()

    expect(field.value).toBe('1500.5')
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 6])
  })

  it('selects an amount worked out by the app on entering it, so typing replaces it', async () => {
    const { wrapper } = await renderExchange()

    await amountInput(wrapper).setValue('100')
    const receive = receiveInput(wrapper).element as HTMLInputElement
    expect(receive.value).toBe('349.60')

    receive.focus()
    await flushPromises()

    expect([receive.selectionStart, receive.selectionEnd]).toEqual([0, 6])
  })

  it('keeps an invalid amount as typed, so it can be fixed', async () => {
    const { wrapper } = await renderExchange()
    const input = amountInput(wrapper)

    await input.setValue('100.555')
    await input.trigger('blur')

    expect((input.element as HTMLInputElement).value).toBe('100.555')
  })

  it('highlights on the rate the price the operation uses', async () => {
    const { wrapper } = await renderExchange()
    const applied = () =>
      wrapper
        .get('[aria-labelledby="rate-title"]')
        .findAll('[data-applied]')
        .map((price) => price.text())

    expect(applied()).toEqual([expect.stringContaining('Venta')])

    await wrapper.get('button[aria-label="Invertir monedas"]').trigger('click')
    expect(applied()).toEqual([expect.stringContaining('Compra')])

    await pickCurrency(wrapper, 'exchange-to', 'PEN')
    expect(applied()).toEqual([])
  })

  it('also shows the rate in a compact band for phones', async () => {
    const { wrapper } = await renderExchange()

    const band = wrapper.get('[aria-labelledby="rate-strip-title"]')
    expect(band.text()).toContain('3.490')
    expect(band.text()).toContain('3.496')
    expect(band.find('[data-applied]').text()).toContain('Venta')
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
    await review(wrapper)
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
