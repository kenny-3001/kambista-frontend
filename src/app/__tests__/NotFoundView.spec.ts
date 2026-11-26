import { enableAutoUnmount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { renderApp } from '@/__tests__/render-app'

describe('unknown routes', () => {
  enableAutoUnmount(afterEach)

  beforeEach(() => {
    localStorage.clear()
  })

  it('show the not found page with a way back', async () => {
    const { wrapper } = await renderApp('/no-existe')

    expect(wrapper.get('h1').text()).toBe('Página no encontrada')
    expect(wrapper.get('a').attributes('href')).toBe('/')
  })

  it('name the page in the browser tab', async () => {
    await renderApp('/no-existe')

    expect(document.title).toBe('Página no encontrada · Kambista')
  })
})
