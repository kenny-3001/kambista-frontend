import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import { createAuthGuard, safeRedirect, type GuardSession } from '../auth-guard'

const Empty = { template: '<div />' }

function setup(session: GuardSession) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/cambiar', component: Empty, meta: { requiresAuth: true } },
      { path: '/historial', component: Empty, meta: { requiresAuth: true } },
      { path: '/login', component: Empty, meta: { guestOnly: true } },
      { path: '/publica', component: Empty },
    ],
  })
  router.beforeEach(createAuthGuard(session))
  return router
}

const session = (isAuthenticated: boolean): GuardSession => ({
  isAuthenticated,
  restore: async () => {},
})

describe('auth guard', () => {
  it('sends visitors without a session to the login, remembering where they were going', async () => {
    const router = setup(session(false))

    await router.push('/historial?startDate=2026-11-20')

    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query).toEqual({
      redirect: '/historial?startDate=2026-11-20',
    })
  })

  it('does not add a redirect when the destination is the home page', async () => {
    const router = setup(session(false))

    await router.push('/cambiar')

    expect(router.currentRoute.value.fullPath).toBe('/login')
  })

  it('lets users with a session in', async () => {
    const router = setup(session(true))

    await router.push('/historial')

    expect(router.currentRoute.value.fullPath).toBe('/historial')
  })

  it('skips the login once logged in, going to the remembered page', async () => {
    const router = setup(session(true))

    await router.push('/login?redirect=/historial')

    expect(router.currentRoute.value.fullPath).toBe('/historial')
  })

  it('leaves public pages open to everyone', async () => {
    const router = setup(session(false))

    await router.push('/publica')

    expect(router.currentRoute.value.fullPath).toBe('/publica')
  })

  it('waits for the stored session to be resumed before deciding', async () => {
    let authenticated = false
    const router = setup({
      get isAuthenticated() {
        return authenticated
      },
      restore: () =>
        new Promise<void>((resolve) =>
          setTimeout(() => {
            authenticated = true
            resolve()
          }, 10),
        ),
    })

    await router.push('/historial')

    expect(router.currentRoute.value.fullPath).toBe('/historial')
  })
})

describe('safeRedirect', () => {
  it.each(['/historial', '/historial?page=2'])('accepts the app path %s', (path) => {
    expect(safeRedirect(path)).toBe(path)
  })

  it.each([
    ['another site', 'https://evil.example'],
    ['a protocol-relative URL', '//evil.example'],
    ['a backslash trick', '/\\evil.example'],
    ['a relative path', 'historial'],
    ['a repeated parameter', ['/a', '/b']],
    ['no value', undefined],
  ])('falls back to the home page for %s', (_label, value) => {
    expect(safeRedirect(value)).toBe('/cambiar')
  })
})
