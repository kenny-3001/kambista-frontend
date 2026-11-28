import Decimal from 'decimal.js'
import { describe, expect, it } from 'vitest'

import {
  amountToSend,
  appliedRate,
  appliedSide,
  convert,
  normalizeAmount,
  sanitizeAmountInput,
} from '../exchange-math'

const prices = { buy: 3.733, sell: 3.739 }

describe('convert', () => {
  it('matches the example of the statement: 100 USD → 373.90 PEN with the sell price', () => {
    expect(convert('100', 'USD', prices).toFixed(2)).toBe('373.90')
  })

  it('divides by the buy price for PEN → USD and rounds to cents', () => {
    // 100 / 3.733 = 26.7881…
    expect(convert('100', 'PEN', prices).toFixed(2)).toBe('26.79')
  })

  it('rounds half up, like the API', () => {
    // 0.5 × 3.733 = 1.8665 → 1.87
    expect(convert('0.5', 'USD', { buy: 1, sell: 3.733 }).toFixed(2)).toBe('1.87')
  })

  it('is exact where floating point is not, so the user is never a cent short', () => {
    // 155 × 3.739 = 579.545 exactly, but plain JavaScript gets 579.5449999…
    expect(Math.round(155 * 3.739 * 100) / 100).toBe(579.54)
    expect(convert('155', 'USD', prices).toFixed(2)).toBe('579.55')
  })

  it('handles the largest allowed amount without losing precision', () => {
    expect(convert('9999999.99', 'USD', prices).toFixed(2)).toBe('37389999.96')
  })
})

describe('appliedRate', () => {
  it('uses the sell price for USD → PEN and the buy price for PEN → USD', () => {
    expect(appliedRate('USD', prices)).toBe(3.739)
    expect(appliedRate('PEN', prices)).toBe(3.733)
  })
})

describe('appliedSide', () => {
  it('names the SUNAT price each direction uses', () => {
    expect(appliedSide('USD', 'PEN')).toBe('sell')
    expect(appliedSide('PEN', 'USD')).toBe('buy')
  })

  it('is null for a pair that cannot be exchanged', () => {
    expect(appliedSide('USD', 'USD')).toBeNull()
    expect(appliedSide('USD', '')).toBeNull()
  })
})

describe('sanitizeAmountInput (what the amount field keeps)', () => {
  it.each([
    ['digits', '1500', '1500'],
    ['letters and symbols', 'abc12x3!', '123'],
    ['spaces', ' 1 500 ', '1500'],
    ['a decimal point', '1500.50', '1500.50'],
    ['a second point', '1.5.0', '1.50'],
    ['a decimal comma', '100,50', '100,50'],
    ['an amount as the app shows it', '$ 1,500.50', '1500.50'],
    ['a large one, with groups', 'S/ 1,234,567.89', '1234567.89'],
    ['only letters', 'abc', ''],
    ['soles written as S/.', 'S/. 100', '100'],
    ['S/. stuck to the amount', 'S/.100.50', '100.50'],
    ['dollars written as US$', 'US$ 20', '20'],
    ['a currency code', '100.50 PEN', '100.50'],
    ['a currency code first', 'USD 1,500.50', '1500.50'],
  ])('keeps only the numbers of %s', (_label, typed, kept) => {
    expect(sanitizeAmountInput(typed)).toBe(kept)
  })

  it('keeps what the validation must explain: too many decimals or digits', () => {
    expect(sanitizeAmountInput('100.555')).toBe('100.555')
    expect(sanitizeAmountInput('10000000')).toBe('10000000')
    // Ambiguous: 1500 or 1.5? Kept, so the form asks how it was meant.
    expect(sanitizeAmountInput('1,500')).toBe('1,500')
  })
})

describe('normalizeAmount', () => {
  it.each([
    ['100', '100'],
    [' 100.50 ', '100.50'],
    ['100,50', '100.50'],
    ['100,5', '100.5'],
    ['.5', '.5'],
    ['100.', '100.'],
  ])('reads "%s" as %s', (raw, expected) => {
    expect(normalizeAmount(raw)).toBe(expected)
  })

  // A comma before three digits may be a thousands separator: not guessed.
  it.each(['', 'abc', '-5', '1e3', '1,250.50', '1.2.3', '1,2,3', '10 000', '1,500', '1,234,567'])(
    'rejects "%s"',
    (raw) => {
      expect(normalizeAmount(raw)).toBeNull()
    },
  )
})

describe('amountToSend (from what is wanted to what must be sent)', () => {
  const rates = { buy: 3.47, sell: 3.484 }

  it('divides by the sell price for USD → PEN and multiplies by the buy price for PEN → USD', () => {
    expect(amountToSend('3484', 'USD', rates).toString()).toBe('1000')
    // 347 ÷ 3.47 is exactly 100, but S/ 346.99 already gives $ 100.00 (99.997, rounded).
    expect(amountToSend('100', 'PEN', rates).toString()).toBe('346.99')
    expect(convert('346.99', 'PEN', rates).toString()).toBe('100')
  })

  it('sends the least that gives at least what was asked', () => {
    const sent = amountToSend('1000', 'USD', rates)
    expect(sent.toString()).toBe('287.03')
    expect(convert(sent.toString(), 'USD', rates).toString()).toBe('1000.01')
    // A cent less falls short.
    expect(convert('287.02', 'USD', rates).toNumber()).toBeLessThan(1000)
  })

  it('never falls short, even where the nearest amount would', () => {
    // S/ 20.00 at 3.465: $ 5.77 (the nearest) gives S/ 19.99, $ 5.78 gives S/ 20.03.
    const sell = { buy: 3.45, sell: 3.465 }
    expect(amountToSend('20', 'USD', sell).toString()).toBe('5.78')
    expect(convert('5.78', 'USD', sell).toString()).toBe('20.03')
    expect(convert('5.77', 'USD', sell).toString()).toBe('19.99')
  })

  it('never falls short for any amount up to S/ 50 or $ 50, both ways', () => {
    for (let cents = 1; cents <= 5000; cents++) {
      const wanted = new Decimal(cents).dividedBy(100).toString()
      for (const from of ['USD', 'PEN'] as const) {
        const sent = amountToSend(wanted, from, rates)
        expect(convert(sent.toString(), from, rates).greaterThanOrEqualTo(wanted)).toBe(true)
        // And it is the least: a cent less would not reach it.
        expect(convert(sent.minus('0.01').toString(), from, rates).lessThan(wanted)).toBe(true)
      }
    }
  })
})
