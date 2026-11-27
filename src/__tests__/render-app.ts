import { flushPromises, mount } from '@vue/test-utils'
import { expect, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory } from 'vue-router'

import App from '@/app/App.vue'
import { createAppRouter } from '@/app/router'
import { connectSession } from '@/features/auth/connect-session'
import { useSessionStore } from '@/features/auth/stores/session'
import { http } from '@/shared/api/http'

/**
 * How long a test waits for a page to show up. Pages load on demand, and the
 * first run after a fresh clone compiles each one then, which can take longer
 * than the 1 s `vi.waitFor` allows by default.
 */
export const PAGE_LOAD = { timeout: 10_000 }

/** A user as the API returns it. */
export const API_USER = {
  id: 'u1',
  nombre: 'Juan Pérez',
  email: 'juan@example.com',
  rol: 'user',
} as const

/** A login or refresh answer. */
export function apiSession(usuario: object = API_USER, n = 1) {
  return { access_token: `access-${n}`, refresh_token: `refresh-${n}`, usuario }
}

/**
 * Mounts the whole app (real router, guards, session and HTTP client) at
 * `path`, attached to the document so focus can be checked. Pair it with
 * `enableAutoUnmount(afterEach)`.
 */
export async function renderApp(path: string) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const session = useSessionStore(pinia)
  connectSession(http, session)
  const router = createAppRouter(createMemoryHistory(), session)

  await router.push(path)
  await router.isReady()
  const wrapper = mount(App, { global: { plugins: [pinia, router] }, attachTo: document.body })
  await flushPromises()

  /** Navigates and waits for the lazy-loaded page to render. */
  async function goTo(target: string) {
    await router.push(target)
    await flushPromises()
  }

  /**
   * Waits until the app shows `target`. Pages load on demand, so a
   * navigation finishes a little after the click that started it.
   */
  async function waitForRoute(target: string) {
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(target), PAGE_LOAD)
    await flushPromises()
  }

  return { wrapper, router, session, goTo, waitForRoute }
}
