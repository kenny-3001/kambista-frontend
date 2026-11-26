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
