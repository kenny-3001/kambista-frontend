import { enableAutoUnmount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { json, mockApi } from '@/__tests__/fake-fetch'
import { API_USER, PAGE_LOAD, apiSession, renderApp } from '@/__tests__/render-app'

/** Opens the app at `path` with a logged-in user. */
async function renderLoggedIn(path: string, usuario: object = API_USER) {
  const api = mockApi({
    'POST /auth/login': () => json(200, apiSession(usuario)),
    'POST /auth/logout': () => new Response(null, { status: 204 }),
  })
  const app = await renderApp('/login')
  await app.session.login('juan@example.com', 'MiClave2024')
  await app.goTo(path)
  return { ...app, requests: api.requests }
}

describe('AppShell', () => {
  enableAutoUnmount(afterEach)

  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends a logged-in user from the home page to the exchange page', async () => {
    const { router, goTo } = await renderLoggedIn('/historial')

    await goTo('/')

    expect(router.currentRoute.value.fullPath).toBe('/cambiar')
  })

  it('shows who is logged in and marks the current page', async () => {
    const { wrapper } = await renderLoggedIn('/historial')

    expect(wrapper.get('header').text()).toContain('Juan Pérez')
    expect(wrapper.get('header').text()).toContain('juan@example.com')
    expect(wrapper.get('header').text()).not.toContain('ADMIN')
    expect(wrapper.findAll('a[aria-current="page"]').map((a) => a.text())).toEqual([
      'Historial',
      'Historial',
    ])
    expect(wrapper.get('main h1').text()).toBe('Historial')
  })

  it('marks administrators', async () => {
    const { wrapper } = await renderLoggedIn('/cambiar', { ...API_USER, rol: 'admin' })

    expect(wrapper.get('header').text()).toContain('ADMIN')
  })

  it('logs out from any page and goes to the login without coming back', async () => {
    const { wrapper, requests, waitForRoute } = await renderLoggedIn('/historial')

    await wrapper.get('header button:last-of-type').trigger('click')

    await waitForRoute('/login')
    expect(requests[requests.length - 1]).toMatchObject({
      method: 'POST',
      body: { refresh_token: 'refresh-1' },
    })
    expect(wrapper.find('header').exists()).toBe(false)
  })

  it('takes the user to the login when the session expires, ready to come back', async () => {
    const page = '/historial?startDate=2026-11-01&endDate=2026-11-10'
    const { wrapper, router, session } = await renderLoggedIn(page)

    session.expire()

    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'), PAGE_LOAD)
    expect(router.currentRoute.value.query.redirect).toBe(page)
    expect(wrapper.get('[role="status"]').text()).toBe(
      'Tu sesión expiró. Inicia sesión nuevamente.',
    )
  })

  it('names the logout button for screen readers on small screens too', async () => {
    const { wrapper } = await renderLoggedIn('/cambiar')

    expect(wrapper.get('header button:last-of-type').text()).toBe('Cerrar sesión')
  })
})
