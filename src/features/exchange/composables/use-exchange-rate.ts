import { onBeforeUnmount, onMounted, ref } from 'vue'

import { toFormAlert, type FormAlert } from '@/shared/ui/alert'

import { exchangeApi, type ExchangeApi, type ExchangeRateDto } from '../api/exchange-api'

/** The API stores a new rate every 30 seconds. */
export const RATE_REFRESH_MS = 30_000

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/**
 * The rate in force, kept fresh while the page is visible. When an update
 * fails, the last known rate stays on screen and `refreshFailed` says so.
 */
export function useExchangeRate(api: ExchangeApi = exchangeApi, refreshMs = RATE_REFRESH_MS) {
  const rate = ref<ExchangeRateDto | null>(null)
  const loading = ref(true)
  /** Why there is no rate to show. */
  const problem = ref<FormAlert | null>(null)
  const refreshFailed = ref(false)

  let timer: ReturnType<typeof setInterval> | undefined
  let controller: AbortController | undefined

  async function load(): Promise<void> {
    controller?.abort()
    const own = new AbortController()
    controller = own
    // Without a rate on screen (first load, retry) show that it is coming.
    if (!rate.value) {
      loading.value = true
    }
    try {
      const current = await api.getCurrentRate(own.signal)
      // Only the latest request may change what is shown.
      if (controller !== own) return
      rate.value = current
      problem.value = null
      refreshFailed.value = false
    } catch (error) {
      if (isAbort(error) || controller !== own) return
      if (rate.value) {
        refreshFailed.value = true
      } else {
        problem.value = toFormAlert(error)
      }
    } finally {
      // A request replaced by a newer one leaves the indicator to that one.
      if (controller === own) {
        loading.value = false
      }
    }
  }

  function start(): void {
    stop()
    void load()
    timer = setInterval(() => void load(), refreshMs)
  }

  function stop(): void {
    clearInterval(timer)
    controller?.abort()
  }

  // No point polling a tab nobody is looking at; catch up when it returns.
  function onVisibilityChange(): void {
    if (document.hidden) {
      stop()
    } else {
      start()
    }
  }

  onMounted(() => {
    // A tab opened in the background loads once and polls only when shown.
    if (document.hidden) {
      void load()
    } else {
      start()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
  })

  onBeforeUnmount(() => {
    stop()
    document.removeEventListener('visibilitychange', onVisibilityChange)
  })

  return { rate, loading, problem, refreshFailed, reload: load }
}
