/** Pages needed for `total` rows; at least one, even when there are none. */
export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize))
}

/** "Mostrando 11–20 de 26 operaciones", or just the count on a single page. */
export function pageSummary(page: number, total: number, pageSize: number): string {
  const noun = total === 1 ? 'operación' : 'operaciones'
  if (pageCount(total, pageSize) === 1) return `${total} ${noun}`
  const from = (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  return `Mostrando ${from}–${to} de ${total} ${noun}`
}

/** "Mostrando 11–20 de 26 operaciones", also on a single page. */
export function rangeShown(page: number, total: number, pageSize: number): string {
  const noun = total === 1 ? 'operación' : 'operaciones'
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  return `Mostrando ${from}–${to} de ${total} ${noun}`
}

/**
 * The page numbers to offer, at most 7 slots: the first and the last always,
 * the current one with its neighbours, and null where pages are skipped.
 * 1 2 3 4 5 … 10 · 1 … 4 5 6 … 10 · 1 … 6 7 8 9 10
 */
export function pageNumbers(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  if (page <= 4) return [1, 2, 3, 4, 5, null, pages]
  if (page >= pages - 3) return [1, null, pages - 4, pages - 3, pages - 2, pages - 1, pages]
  return [1, null, page - 1, page, page + 1, null, pages]
}
