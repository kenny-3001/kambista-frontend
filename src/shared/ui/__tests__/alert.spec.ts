import { describe, expect, it } from 'vitest'

import { ApiError } from '../../api/api-error'
import { toFormAlert, UNKNOWN_ERROR_MESSAGE } from '../alert'

describe('toFormAlert', () => {
  it("shows the API's message as an error", () => {
    expect(toFormAlert(new ApiError(409, 'SAME_CURRENCY', 'Monedas iguales'))).toEqual({
      tone: 'error',
      message: 'Monedas iguales',
    })
  })

  it.each([
    [429, 'TOO_MANY_LOGIN_ATTEMPTS'],
    [503, 'EXCHANGE_RATE_NOT_AVAILABLE'],
  ])('treats having to wait (%i) as a warning', (status, code) => {
    expect(toFormAlert(new ApiError(status, code, 'Espera'))).toEqual({
      tone: 'warning',
      message: 'Espera',
    })
  })

  it('never shows the details of an unexpected failure', () => {
    expect(toFormAlert(new TypeError('undefined is not a function'))).toEqual({
      tone: 'error',
      message: UNKNOWN_ERROR_MESSAGE,
    })
  })
})
