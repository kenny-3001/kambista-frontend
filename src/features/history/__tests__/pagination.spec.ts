import { describe, expect, it } from 'vitest'

import { pageCount, pageSummary } from '../pagination'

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
