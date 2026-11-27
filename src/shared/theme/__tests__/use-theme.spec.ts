import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import ThemeToggle from '@/shared/ui/ThemeToggle.vue'

import { initTheme, THEME_STORAGE_KEY, useTheme } from '../use-theme'

function stubSystem(dark: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn<() => object>(() => ({ matches: dark, addEventListener: vi.fn<() => void>() })),
  )
}

describe('theme', () => {
  beforeEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.theme
    document.head.innerHTML = '<meta name="theme-color" content="#0B7F86" />'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('starts light or dark following the system when nothing was chosen', () => {
    stubSystem(true)
    initTheme()

    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('keeps what the page already decided before it painted', () => {
    stubSystem(true)
    document.documentElement.dataset.theme = 'light'
    initTheme()

    expect(useTheme().theme.value).toBe('light')
  })

  it('switches between light and dark, remembers it and tints the browser bar', () => {
    stubSystem(false)
    initTheme()
    const { toggleTheme, isDark } = useTheme()

    toggleTheme()
    expect(isDark.value).toBe(true)
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute('content')).toBe(
      '#030712',
    )

    toggleTheme()
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
  })

  it('fades the colors during the switch, then stops', () => {
    vi.useFakeTimers()
    stubSystem(false)
    initTheme()

    useTheme().toggleTheme()
    expect(document.documentElement.classList.contains('theme-transition')).toBe(true)
    vi.advanceTimersByTime(400)

    expect(document.documentElement.classList.contains('theme-transition')).toBe(false)
  })

  it('still switches when the storage is blocked', () => {
    stubSystem(false)
    initTheme()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })

    expect(() => useTheme().toggleTheme()).not.toThrow()
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('names the toggle for what it will do', async () => {
    stubSystem(false)
    initTheme()
    const wrapper = mount(ThemeToggle)

    expect(wrapper.get('button').attributes('aria-label')).toBe('Cambiar a modo oscuro')
    await wrapper.get('button').trigger('click')
    expect(wrapper.get('button').attributes('aria-label')).toBe('Cambiar a modo claro')
  })
})
