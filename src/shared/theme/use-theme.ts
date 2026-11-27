import { computed, ref } from 'vue'

export type Theme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'kambista-theme'

/** Browser colors of the address bar, one per theme. */
const THEME_COLORS: Record<Theme, string> = { light: '#0B7F86', dark: '#030712' }

function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark'
}

function storedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY)
    return isTheme(value) ? value : null
  } catch {
    // Private windows and blocked storage: the choice just is not remembered.
    return null
  }
}

function systemTheme(): Theme {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** The inline script in index.html already chose it before the first paint. */
function currentTheme(): Theme {
  const applied = document.documentElement.dataset.theme
  return isTheme(applied) ? applied : (storedTheme() ?? systemTheme())
}

const theme = ref<Theme>('light')

function apply(next: Theme, { animate }: { animate: boolean }): void {
  const root = document.documentElement
  if (animate) {
    // A brief class fades the colors instead of switching them abruptly.
    root.classList.add('theme-transition')
    window.setTimeout(() => root.classList.remove('theme-transition'), 320)
  }
  root.dataset.theme = next
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[next])
  theme.value = next
}

/**
 * Starts the theme: the saved choice, or the system's. While the person has
 * not chosen, the page follows the system when it switches.
 */
export function initTheme(): void {
  apply(currentTheme(), { animate: false })
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (!storedTheme()) apply(systemTheme(), { animate: true })
  })
}

export function useTheme() {
  function setTheme(next: Theme): void {
    apply(next, { animate: true })
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // Not remembered, but it still applies to this visit.
    }
  }

  return {
    theme,
    isDark: computed(() => theme.value === 'dark'),
    setTheme,
    toggleTheme: () => setTheme(theme.value === 'dark' ? 'light' : 'dark'),
  }
}
