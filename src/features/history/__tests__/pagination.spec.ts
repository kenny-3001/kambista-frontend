import { describe, expect, it } from 'vitest'

import { pageCount, pageNumbers, pageSummary, rangeShown } from '../pagination'

describe('pageCount', () => {
  it('is at least one page', () => {
    expect(pageCount(0, 10)).toBe(1)
    expect(pageCount(10, 10)).toBe(1)
    expect(pageCount(11, 10)).toBe(2)
  })
})

describe('pageSummary', () => {
  it('says which rows are shown when there are several pages', () => {
    expect(pageSummary(1, 23, 10)).toBe('Mostrando 1–10 de 23 operaciones')
    expect(pageSummary(3, 23, 10)).toBe('Mostrando 21–23 de 23 operaciones')
  })

  it('just counts them on a single page, singular for one', () => {
    expect(pageSummary(1, 7, 10)).toBe('7 operaciones')
    expect(pageSummary(1, 1, 10)).toBe('1 operación')
  })
})

describe('rangeShown', () => {
  it('says which rows are shown, also on a single page', () => {
    expect(rangeShown(2, 26, 10)).toBe('Mostrando 11–20 de 26 operaciones')
    expect(rangeShown(1, 3, 10)).toBe('Mostrando 1–3 de 3 operaciones')
    expect(rangeShown(1, 1, 10)).toBe('Mostrando 1–1 de 1 operación')
  })
})

describe('pageNumbers', () => {
  it('lists every page when there are a few', () => {
    expect(pageNumbers(1, 1)).toEqual([1])
    expect(pageNumbers(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('skips pages far from the current one, keeping the first and the last', () => {
    expect(pageNumbers(1, 10)).toEqual([1, 2, 3, 4, 5, null, 10])
    expect(pageNumbers(5, 10)).toEqual([1, null, 4, 5, 6, null, 10])
    expect(pageNumbers(10, 10)).toEqual([1, null, 6, 7, 8, 9, 10])
  })
})
