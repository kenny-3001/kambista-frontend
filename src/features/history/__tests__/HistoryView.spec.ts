import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { apiError, json, mockApi, type RecordedRequest } from '@/__tests__/fake-fetch'
import { API_USER, apiSession, renderApp } from '@/__tests__/render-app'

/** 23 operations, newest first, one per hour back from 26/11 08:00 Lima. */
const ALL = Array.from({ length: 23 }, (_, i) => ({
  id: `tx-${i + 1}`,
  monedaOrigen: i % 2 === 0 ? 'USD' : 'PEN',
  monedaDestino: i % 2 === 0 ? 'PEN' : 'USD',
  monto: 100 + i,
  montoCambiado: 349.6,
  tipoCambio: 3.496,
  fecha: new Date(Date.UTC(2026, 10, 26, 13 - i)).toISOString(),
}))

/** What GET /users answers to the admin's picker. */
const USERS = [
  { id: 'u2', nombre: 'Ana Torres', email: 'ana@example.com', rol: 'user' },
  { id: 'u3', nombre: 'Luis Rojas', email: 'luis@example.com', rol: 'user' },
]

type Handler = (request: RecordedRequest) => Response | Promise<Response>

/** Pages through ALL like the API does, total in X-Total-Count. */
const paged: Handler = ({ url }) => {
  const page = Number(url.searchParams.get('page'))
  const limit = Number(url.searchParams.get('limit'))
  const items = ALL.slice((page - 1) * limit, page * limit)
  return json(200, items, { 'X-Total-Count': String(ALL.length) })
}

async function renderHistory(
  path = '/historial',
  { history = paged, admin = false }: { history?: Handler; admin?: boolean } = {},
) {
  const api = mockApi({
    'POST /auth/login': () => json(200, apiSession({ ...API_USER, rol: admin ? 'admin' : 'user' })),
    'GET /transactions/history': history,
    'GET /users': ({ url }) => {
      const term = (url.searchParams.get('search') ?? '').toLowerCase()
      return json(
        200,
        USERS.filter((u) => `${u.nombre} ${u.email}`.toLowerCase().includes(term)),
      )
    },
  })
  const app = await renderApp('/login')
  await app.session.login('juan@example.com', 'MiClave2024')
  await app.goTo(path)
  const historyRequests = () =>
    api.requests
      .filter((r) => r.url.pathname.endsWith('/transactions/history'))
      .map((r) => Object.fromEntries(r.url.searchParams))
  return {
    ...app,
    historyRequests,
    lastRequest: () => {
      const all = historyRequests()
      return all[all.length - 1]
    },
  }
}

type Wrapper = Awaited<ReturnType<typeof renderHistory>>['wrapper']

const rows = (wrapper: Wrapper) => wrapper.findAll('tbody tr').map((row) => row.text())
const button = (wrapper: Wrapper, label: string) =>
  label === ''
    ? wrapper.get('button[aria-label="Mes anterior"]')
    : wrapper.findAll('button').find((b) => b.text() === label)!
const click = async (wrapper: Wrapper, label: string) => {
  await button(wrapper, label).trigger('click')
  await flushPromises()
}
const rangeField = (wrapper: Wrapper) => wrapper.get('#history-range')
/** Picks a range as a person does: opens the calendar, clicks both days, applies. */
const pickRange = async (wrapper: Wrapper, start: string, end: string) => {
  await rangeField(wrapper).trigger('click')
  await flushPromises()
  for (const date of [start, end]) {
    for (let tries = 0; !wrapper.find(`[data-date="${date}"]`).exists() && tries < 24; tries++) {
      await button(wrapper, '').trigger('click')
    }
    await wrapper.get(`[data-date="${date}"]`).trigger('click')
  }
  await click(wrapper, 'Aplicar')
}
const search = async (wrapper: Wrapper) => {
  await wrapper.get('form[aria-label="Filtros"]').trigger('submit')
  await flushPromises()
}

describe('HistoryView', () => {
  enableAutoUnmount(afterEach)

  beforeEach(() => {
    localStorage.clear()
    // 10:00 in Lima on 26/11/2026.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-26T15:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('opens with the last 7 days in Peru, newest first, and says so in the URL', async () => {
    const { wrapper, router, historyRequests } = await renderHistory()

    expect(historyRequests()).toEqual([
      { startDate: '2026-11-20', endDate: '2026-11-26', page: '1', limit: '10' },
    ])
    expect(router.currentRoute.value.fullPath).toBe(
      '/historial?startDate=2026-11-20&endDate=2026-11-26',
    )
    expect(rows(wrapper)).toHaveLength(10)
    expect(rows(wrapper)[0]).toBe('26/11/2026 · 08:00USD → PEN$ 100.003.496S/ 349.60')
    expect(rows(wrapper)[1]).toContain('PEN → USDS/ 101.003.496$ 349.60')
    expect(wrapper.text()).toContain('Mostrando 1–10 de 23 operaciones')
    expect(wrapper.get('nav[aria-label="Paginación"] [aria-current="page"]').text()).toBe('1')
    expect(rangeField(wrapper).text()).toBe('20/11/2026 – 26/11/2026')
    expect(document.title).toBe('Historial · Kambista')
  })

  it('moves between pages, keeping the page in the URL', async () => {
    const { wrapper, router, lastRequest } = await renderHistory()
    expect(button(wrapper, 'Anterior').attributes('disabled')).toBeDefined()

    await click(wrapper, 'Siguiente')
    expect(lastRequest()).toMatchObject({ page: '2', limit: '10' })
    expect(router.currentRoute.value.query.page).toBe('2')
    expect(wrapper.text()).toContain('Mostrando 11–20 de 23 operaciones')

    await click(wrapper, 'Siguiente')
    expect(wrapper.text()).toContain('Mostrando 21–23 de 23 operaciones')
    expect(rows(wrapper)).toHaveLength(3)
    expect(button(wrapper, 'Siguiente').attributes('disabled')).toBeDefined()

    await click(wrapper, 'Anterior')
    expect(lastRequest()).toMatchObject({ page: '2' })
  })

  it('opens the page and range of a shared link', async () => {
    const { wrapper, lastRequest } = await renderHistory(
      '/historial?startDate=2026-11-01&endDate=2026-11-15&page=3',
    )

    expect(lastRequest()).toMatchObject({
      startDate: '2026-11-01',
      endDate: '2026-11-15',
      page: '3',
    })
    expect(rangeField(wrapper).text()).toBe('01/11/2026 – 15/11/2026')
  })

  it('searches a range picked on the calendar right away, from the first page', async () => {
    const { wrapper, router, lastRequest } = await renderHistory()
    await click(wrapper, 'Siguiente')

    await pickRange(wrapper, '2026-10-25', '2026-11-10')

    expect(lastRequest()).toEqual({
      startDate: '2026-10-25',
      endDate: '2026-11-10',
      page: '1',
      limit: '10',
    })
    expect(router.currentRoute.value.fullPath).toBe(
      '/historial?startDate=2026-10-25&endDate=2026-11-10',
    )
    expect(rangeField(wrapper).text()).toBe('25/10/2026 – 10/11/2026')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('refreshes when the same filters are searched again', async () => {
    const { wrapper, historyRequests } = await renderHistory()

    await search(wrapper)

    expect(historyRequests()).toHaveLength(2)
  })

  it('clears the filters back to the last 7 days, searching right away', async () => {
    const { wrapper, router, lastRequest } = await renderHistory(
      '/historial?startDate=2026-11-01&endDate=2026-11-15&page=2',
    )
    expect(button(wrapper, 'Limpiar filtros').attributes('disabled')).toBeUndefined()

    await click(wrapper, 'Limpiar filtros')

    expect(lastRequest()).toEqual({
      startDate: '2026-11-20',
      endDate: '2026-11-26',
      page: '1',
      limit: '10',
    })
    expect(router.currentRoute.value.fullPath).toBe(
      '/historial?startDate=2026-11-20&endDate=2026-11-26',
    )
    expect(rangeField(wrapper).text()).toBe('20/11/2026 – 26/11/2026')
    // Nothing left to clear.
    expect(button(wrapper, 'Limpiar filtros').attributes('disabled')).toBeDefined()
  })

  it('offers no shortcuts: the range comes from the calendar', async () => {
    const { wrapper } = await renderHistory()

    for (const label of ['Hoy', 'Últimos 7 días', 'Este mes']) {
      expect(wrapper.findAll('button').some((b) => b.text() === label)).toBe(false)
    }
  })

  it('does not search until both days are picked', async () => {
    const { wrapper, historyRequests } = await renderHistory()

    await rangeField(wrapper).trigger('click')
    await flushPromises()
    await wrapper.get('[data-date="2026-11-03"]').trigger('click')

    expect(button(wrapper, 'Aplicar').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Desde el 03/11/2026 · elige el día final')
    expect(historyRequests()).toHaveLength(1)
  })

  it('leaves the range as it was when the calendar is cancelled', async () => {
    const { wrapper, historyRequests } = await renderHistory()

    await rangeField(wrapper).trigger('click')
    await flushPromises()
    await wrapper.get('[data-date="2026-11-03"]').trigger('click')
    await wrapper.get('[data-date="2026-11-05"]').trigger('click')
    await click(wrapper, 'Cancelar')

    expect(rangeField(wrapper).text()).toBe('20/11/2026 – 26/11/2026')
    expect(historyRequests()).toHaveLength(1)
    expect(document.activeElement?.id).toBe('history-range')
  })

  it('brings the fields back with the browser history', async () => {
    const { wrapper, router } = await renderHistory()
    await pickRange(wrapper, '2026-11-26', '2026-11-26')
    expect(rangeField(wrapper).text()).toBe('26/11/2026 – 26/11/2026')

    router.back()
    await vi.waitFor(() => expect(router.currentRoute.value.query.startDate).toBe('2026-11-20'))
    await flushPromises()

    expect(rangeField(wrapper).text()).toBe('20/11/2026 – 26/11/2026')
  })

  it('keeps the keyboard focus on the pagination at the first and last page', async () => {
    const { wrapper } = await renderHistory()

    for (let page = 1; page < 3; page++) {
      ;(button(wrapper, 'Siguiente').element as HTMLElement).focus()
      await click(wrapper, 'Siguiente')
    }
    expect(document.activeElement?.textContent?.trim()).toBe('Anterior')

    for (let page = 3; page > 1; page--) {
      ;(button(wrapper, 'Anterior').element as HTMLElement).focus()
      await click(wrapper, 'Anterior')
    }
    expect(document.activeElement?.textContent?.trim()).toBe('Siguiente')
  })

  it('moves a page past the end to the last one, without saying it is empty', async () => {
    const { router, lastRequest } = await renderHistory(
      '/historial?startDate=2026-11-20&endDate=2026-11-26&page=9',
    )

    expect(router.currentRoute.value.query.page).toBe('3')
    expect(lastRequest()).toMatchObject({ page: '3' })
  })

  it('never says the range is empty while leaving a page past the end', async () => {
    // Watches every change of the page, not just how it ends up.
    let saidEmpty = false
    const observer = new MutationObserver(() => {
      saidEmpty ||= document.body.textContent?.includes('No hay operaciones') ?? false
    })
    observer.observe(document.body, { childList: true, subtree: true, characterData: true })

    const { wrapper } = await renderHistory(
      '/historial?startDate=2026-11-20&endDate=2026-11-26&page=9',
    )
    await vi.waitFor(() => expect(rows(wrapper)).toHaveLength(3))
    observer.disconnect()

    expect(saidEmpty).toBe(false)
  })

  it('moves a page past the end of an empty range to the first one', async () => {
    const { router, wrapper } = await renderHistory(
      '/historial?startDate=2026-11-20&endDate=2026-11-26&page=5',
      { history: () => json(200, [], { 'X-Total-Count': '0' }) },
    )

    expect(router.currentRoute.value.query).not.toHaveProperty('page')
    expect(wrapper.text()).toContain('No hay operaciones en este rango')
  })

  it('leaves the page cleanly, without asking for more history', async () => {
    const { wrapper, waitForRoute, historyRequests } = await renderHistory()

    const link = wrapper.findAll('header a').find((a) => a.text() === 'Cambiar')!
    await link.trigger('click')

    await waitForRoute('/cambiar')
    expect(historyRequests()).toHaveLength(1)
  })

  it('tells screen readers the outcome of each search', async () => {
    let empty = false
    const { wrapper } = await renderHistory('/historial', {
      history: (request) => (empty ? json(200, [], { 'X-Total-Count': '0' }) : paged(request)),
    })
    const announced = () => wrapper.get('p[aria-live="polite"]').text()
    expect(announced()).toBe('Mostrando 1–10 de 23 operaciones')

    await click(wrapper, 'Siguiente')
    expect(announced()).toBe('Mostrando 11–20 de 23 operaciones')

    empty = true
    await pickRange(wrapper, '2026-11-26', '2026-11-26')
    expect(announced()).toBe('No hay operaciones en este rango')
  })

  describe('for a user', () => {
    it('has no user field and never sends a userId', async () => {
      const { wrapper, router, lastRequest } = await renderHistory(
        '/historial?startDate=2026-11-20&endDate=2026-11-26&userId=u2',
      )

      expect(wrapper.find('#history-user').exists()).toBe(false)
      expect(lastRequest()).not.toHaveProperty('userId')
      expect(router.currentRoute.value.query).not.toHaveProperty('userId')
    })
  })

  describe('for an admin', () => {
    it("reads another user's history, picking them by name", async () => {
      const { wrapper, router, lastRequest } = await renderHistory('/historial', { admin: true })

      await wrapper.get('#history-user').setValue('ana')
      await vi.waitFor(() => expect(wrapper.findAll('[role="option"]')).toHaveLength(1))
      await wrapper.get('[role="option"]').trigger('click')
      await search(wrapper)

      expect(lastRequest()).toMatchObject({ userId: 'u2', page: '1' })
      expect(router.currentRoute.value.query.userId).toBe('u2')
      expect(wrapper.text()).toContain('Historial de Ana Torres · ana@example.com')
      expect(wrapper.text()).toContain('ana@example.com')
    })

    it('can clear a user picked but not searched yet', async () => {
      const { wrapper } = await renderHistory('/historial', { admin: true })
      expect(button(wrapper, 'Limpiar filtros').attributes('disabled')).toBeDefined()

      await wrapper.get('#history-user').setValue('ana')
      await vi.waitFor(() => expect(wrapper.findAll('[role="option"]')).toHaveLength(1))
      await wrapper.get('[role="option"]').trigger('click')

      expect(button(wrapper, 'Limpiar filtros').attributes('disabled')).toBeUndefined()
    })

    it('clears the chosen user too', async () => {
      const { wrapper, router, lastRequest } = await renderHistory(
        '/historial?startDate=2026-11-20&endDate=2026-11-26&userId=u2',
        { admin: true },
      )

      await click(wrapper, 'Limpiar filtros')

      expect(lastRequest()).not.toHaveProperty('userId')
      expect(router.currentRoute.value.query).not.toHaveProperty('userId')
      expect((wrapper.get('#history-user').element as HTMLInputElement).value).toBe('')
    })

    it('reads their own history while the field is empty', async () => {
      const { wrapper, lastRequest } = await renderHistory('/historial', { admin: true })

      expect(wrapper.get('#history-user-hint').text()).toBe('Vacío: ves tu propio historial.')
      expect(lastRequest()).not.toHaveProperty('userId')
    })

    it('names the user who has no operations, and offers the own history back', async () => {
      const { wrapper, router, lastRequest } = await renderHistory('/historial', {
        admin: true,
        history: () => json(200, [], { 'X-Total-Count': '0' }),
      })

      await wrapper.get('#history-user').setValue('ana')
      await vi.waitFor(() => expect(wrapper.findAll('[role="option"]')).toHaveLength(1))
      await wrapper.get('[role="option"]').trigger('click')
      await search(wrapper)

      expect(wrapper.text()).toContain('No hay operaciones en este rango')
      expect(wrapper.text()).toContain(
        'Ana Torres no tiene operaciones entre el 20/11/2026 y 26/11/2026. Prueba con otras fechas.',
      )
      expect(wrapper.text()).not.toContain('ID')

      await click(wrapper, 'Ver mi historial')

      expect(router.currentRoute.value.query).not.toHaveProperty('userId')
      expect(lastRequest()).not.toHaveProperty('userId')
    })

    it('says "Este usuario" when only the id is known (an old link)', async () => {
      const { wrapper } = await renderHistory(
        '/historial?startDate=2026-11-20&endDate=2026-11-26&userId=nadie',
        { admin: true, history: () => json(200, [], { 'X-Total-Count': '0' }) },
      )

      expect(wrapper.text()).toContain(
        'Este usuario no tiene operaciones entre el 20/11/2026 y 26/11/2026.',
      )
    })
  })

  it('heads the results with whose they are, how many and the range', async () => {
    const { wrapper } = await renderHistory()

    const header = wrapper.get('[data-results-header]').text()
    expect(header).toContain('Tus operaciones')
    expect(header).toContain('23 operaciones')
    expect(header).toContain('20/11/2026 – 26/11/2026')
  })

  it('shows the page options also when everything fits in one page', async () => {
    const { wrapper } = await renderHistory('/historial', {
      history: () => json(200, ALL.slice(0, 3), { 'X-Total-Count': '3' }),
    })

    expect(wrapper.get('[data-results-header]').text()).toContain('3 operaciones')
    const nav = wrapper.get('nav[aria-label="Paginación"]')
    expect(nav.get('[aria-current="page"]').text()).toBe('1')
    expect(button(wrapper, 'Anterior').attributes('disabled')).toBeDefined()
    expect(button(wrapper, 'Siguiente').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Mostrando 1–3 de 3 operaciones · 10 por página')
  })

  it('jumps to a page by its number', async () => {
    const { wrapper, router, lastRequest } = await renderHistory()

    await wrapper.get('button[aria-label="Página 3"]').trigger('click')
    await flushPromises()

    expect(lastRequest()).toMatchObject({ page: '3', limit: '10' })
    expect(router.currentRoute.value.query.page).toBe('3')
    expect(wrapper.get('nav[aria-label="Paginación"] [aria-current="page"]').text()).toBe('3')
    expect(rows(wrapper)).toHaveLength(3)
  })

  it('says when there are no operations in the range, with a way to make one', async () => {
    const { wrapper } = await renderHistory('/historial', {
      history: () => json(200, [], { 'X-Total-Count': '0' }),
    })

    expect(wrapper.text()).toContain('No hay operaciones en este rango')
    expect(wrapper.text()).toContain('No registraste cambios entre el 20/11/2026 y 26/11/2026.')
    const link = wrapper.findAll('a').find((a) => a.text() === 'Hacer un cambio')
    expect(link?.attributes('href')).toBe('/cambiar')
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('shows that it is loading before the first answer', async () => {
    let answer!: () => void
    const { wrapper } = await renderHistory('/historial', {
      history: (request) =>
        new Promise((resolve) => {
          answer = () => resolve(paged(request) as Response)
        }),
    })

    expect(wrapper.get('[role="status"]').text()).toBe('Cargando operaciones…')
    expect(wrapper.get('section').attributes('aria-busy')).toBe('true')

    answer()
    await flushPromises()
    expect(wrapper.text()).not.toContain('Cargando operaciones…')
    expect(rows(wrapper)).toHaveLength(10)
  })

  it('explains a failure and can retry', async () => {
    let fail = true
    const { wrapper } = await renderHistory('/historial', {
      history: (request) =>
        fail
          ? apiError(503, 'SERVICE_UNAVAILABLE', 'El servicio no está disponible.')
          : paged(request),
    })

    expect(wrapper.get('[role="status"]').text()).toBe('El servicio no está disponible.')
    expect(wrapper.find('table').exists()).toBe(false)

    fail = false
    await click(wrapper, 'Reintentar')

    expect(rows(wrapper)).toHaveLength(10)
  })
})
