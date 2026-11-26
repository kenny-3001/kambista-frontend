import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import App from '../App.vue'
import { createAppRouter } from '../router'

async function renderAt(path: string) {
  const router = createAppRouter(createMemoryHistory(), {
    isAuthenticated: false,
    restore: async () => {},
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(App, { global: { plugins: [router] } })
  // Views are lazy-loaded; let them resolve before asserting.
  await flushPromises()
  return wrapper
}

describe('unknown routes', () => {
  it('show the not found page with a way back', async () => {
    const wrapper = await renderAt('/no-existe')

    expect(wrapper.get('h1').text()).toBe('Página no encontrada')
    expect(wrapper.get('a').attributes('href')).toBe('/')
  })

  it('name the page in the browser tab', async () => {
    await renderAt('/no-existe')

    expect(document.title).toBe('Página no encontrada · Kambista')
  })
})
