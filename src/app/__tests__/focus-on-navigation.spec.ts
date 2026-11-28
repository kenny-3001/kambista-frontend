import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NavigationHookAfter, RouteLocationNormalized, Router } from 'vue-router'

import { json, mockApi } from '@/__tests__/fake-fetch'
import { PAGE_LOAD, apiSession, renderApp } from '@/__tests__/render-app'

import { focusPageOnNavigation } from '../focus-on-navigation'

const focusedText = () => document.activeElement?.textContent?.trim()

async function renderLoggedIn(path: string) {
  mockApi({
    'POST /auth/login': () => json(200, apiSession()),
    'GET /exchange-rate': () => json(503, { statusCode: 503, error: 'X', message: 'Sin tipo' }),
    'GET /transactions/history': () => json(200, [], { 'X-Total-Count': '0' }),
  })
  const app = await renderApp('/login')
  await app.session.login('juan@example.com', 'MiClave2024')
  await app.goTo(path)
  return app
}

describe('focus on navigation', () => {
  enableAutoUnmount(afterEach)

  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('leaves the first page load alone, then moves to each new page', async () => {
    let afterEach!: NavigationHookAfter
    focusPageOnNavigation({
      afterEach: (hook: NavigationHookAfter) => (afterEach = hook),
    } as unknown as Router)
    const route = (path: string, matched: object[] = [{}]) =>
      ({ path, matched }) as unknown as RouteLocationNormalized
    const page = document.createElement('main')
    page.innerHTML = '<h1>Cambiar divisas</h1>'
    document.body.append(page)

    // The first load comes from no route at all.
    await afterEach(route('/cambiar'), route('/', []))
    expect(document.activeElement).toBe(document.body)

    await afterEach(route('/cambiar'), route('/login'))
    expect(focusedText()).toBe('Cambiar divisas')
    page.remove()
  })

  it("moves the focus to the new page's heading", async () => {
    const { wrapper, router } = await renderLoggedIn('/cambiar')
    expect(focusedText()).toBe('Cambiar divisas')

    const link = wrapper.findAll('header a').find((a) => a.text() === 'Historial')!
    await link.trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/historial'), PAGE_LOAD)
    await vi.waitFor(() => expect(focusedText()).toBe('Historial'))

    // Focusable by script only: the Tab key does not stop on it.
    expect(document.activeElement?.getAttribute('tabindex')).toBe('-1')
  })

  it('keeps the focus when only the filters or the page change', async () => {
    const { router } = await renderLoggedIn('/historial')
    const field = document.getElementById('history-range')!
    field.focus()

    // What applying a new range does: same page, other dates in the URL.
    await router.push({
      path: '/historial',
      query: { startDate: '2026-11-01', endDate: '2026-11-02' },
    })
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/historial')
    expect(document.activeElement).toBe(field)
  })

  it('lets keyboard users skip the header', async () => {
    const { wrapper } = await renderLoggedIn('/cambiar')
    ;(document.activeElement as HTMLElement | null)?.blur()

    const skip = wrapper.get('a[href="#contenido"]')
    expect(skip.text()).toBe('Saltar al contenido')
    // It is the first element the Tab key reaches.
    expect(wrapper.element.querySelector('a, button, input, select')).toBe(skip.element)

    await skip.trigger('click')

    expect(focusedText()).toBe('Cambiar divisas')
  })
})
