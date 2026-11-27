import { describe, expect, it } from 'vitest'

import { amountHint, EXCHANGE_MESSAGES, validateExchange, type ExchangeForm } from '../validation'

const prices = { buy: 3.49, sell: 3.496 }
const form = (overrides: Partial<ExchangeForm> = {}): ExchangeForm => ({
  monto: '100',
  monedaOrigen: 'USD',
  monedaDestino: 'PEN',
  ...overrides,
})

describe('validateExchange (rules of the statement)', () => {
  it('accepts a valid operation', () => {
    expect(validateExchange(form(), prices)).toEqual({})
    expect(validateExchange(form({ monto: '9999999.99' }), prices)).toEqual({})
    expect(validateExchange(form({ monto: '0,50' }), prices)).toEqual({})
  })

  it('does not accept empty fields', () => {
    expect(validateExchange({ monto: ' ', monedaOrigen: '', monedaDestino: '' }, prices)).toEqual({
      monto: EXCHANGE_MESSAGES.amountRequired,
      monedaOrigen: EXCHANGE_MESSAGES.sourceRequired,
      monedaDestino: EXCHANGE_MESSAGES.targetRequired,
    })
  })

  it('does not accept the same currency on both sides', () => {
    expect(validateExchange(form({ monedaDestino: 'USD' }), prices)).toEqual({
      monedaDestino: EXCHANGE_MESSAGES.sameCurrency,
    })
  })

  it('accepts at most 2 decimals', () => {
    expect(validateExchange(form({ monto: '100.55' }), prices)).toEqual({})
    expect(validateExchange(form({ monto: '100.555' }), prices).monto).toBe(
      EXCHANGE_MESSAGES.amountTooManyDecimals,
    )
  })

  it('accepts at most 7 integer digits (9,999,999.99)', () => {
    expect(validateExchange(form({ monto: '10000000' }), prices).monto).toBe(
      EXCHANGE_MESSAGES.amountTooLarge,
    )
  })

  it.each([
    ['abc', EXCHANGE_MESSAGES.amountNotANumber],
    // The app shows "1,500.00": "1,500" could mean 1500 or 1.5.
    ['1,500', EXCHANGE_MESSAGES.amountAmbiguousComma],
    ['1,234,567', EXCHANGE_MESSAGES.amountAmbiguousComma],
    ['-5', EXCHANGE_MESSAGES.amountNotANumber],
    ['0', EXCHANGE_MESSAGES.amountNotPositive],
    ['0.00', EXCHANGE_MESSAGES.amountNotPositive],
  ])('explains why "%s" is not a valid amount', (monto, message) => {
    expect(validateExchange(form({ monto }), prices).monto).toBe(message)
  })

  it('warns when the result would round to zero, if the rate is known', () => {
    // S/ 0.01 ÷ 3.49 = $ 0.0029 → $ 0.00
    const tiny = form({ monto: '0.01', monedaOrigen: 'PEN', monedaDestino: 'USD' })

    expect(validateExchange(tiny, prices).monto).toBe(EXCHANGE_MESSAGES.amountTooSmall)
    expect(validateExchange(tiny, null)).toEqual({})
  })
})

describe('amountHint (explains the missing estimate while typing)', () => {
  it('names what is wrong with a typed amount', () => {
    expect(amountHint(form({ monto: '100.555' }), prices)).toBe(
      EXCHANGE_MESSAGES.amountTooManyDecimals,
    )
    expect(amountHint(form({ monto: '10000000' }), prices)).toBe(EXCHANGE_MESSAGES.amountTooLarge)
    expect(amountHint(form({ monto: '1,500' }), prices)).toBe(
      EXCHANGE_MESSAGES.amountAmbiguousComma,
    )
    expect(amountHint(form({ monto: 'abc' }), prices)).toBe(EXCHANGE_MESSAGES.amountNotANumber)
  })

  it('stays quiet while the amount may still become valid', () => {
    expect(amountHint(form({ monto: '' }), prices)).toBeUndefined()
    expect(amountHint(form({ monto: '0' }), prices)).toBeUndefined()
    expect(amountHint(form({ monto: '0.' }), prices)).toBeUndefined()
    expect(amountHint(form({ monto: '100' }), prices)).toBeUndefined()
  })
})
