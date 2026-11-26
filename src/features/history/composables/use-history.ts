import { onBeforeUnmount, ref, watch } from 'vue'

import type { TransactionDto } from '@/features/exchange/api/exchange-api'
import { toFormAlert, type FormAlert } from '@/shared/ui/alert'

import { historyApi, type HistoryApi } from '../api/history-api'
import { historyQueryKey, type HistoryQuery } from '../history-query'

/** Rows per page. */
export const HISTORY_PAGE_SIZE = 10

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/**
 * The page of history that `query` asks for, loaded again whenever it asks
 * for something else. A newer query cancels the one still on its way.
 */
export function useHistory(query: () => HistoryQuery, api: HistoryApi = historyApi) {
  const items = ref<TransactionDto[]>([])
  const total = ref(0)
  const loading = ref(true)
  const problem = ref<FormAlert | null>(null)

  let controller: AbortController | undefined

  async function load(): Promise<void> {
    controller?.abort()
    const own = new AbortController()
    controller = own
    const { startDate, endDate, userId, page } = query()

    loading.value = true
    try {
      const result = await api.getHistory(
        { startDate, endDate, userId: userId || undefined, page, limit: HISTORY_PAGE_SIZE },
        own.signal,
      )
      // Only the latest request may change what is shown.
      if (controller !== own) return
      items.value = result.items
      total.value = result.total
      problem.value = null
    } catch (error) {
      if (isAbort(error) || controller !== own) return
      // Rows of an earlier query would read as the answer to this one.
      items.value = []
      total.value = 0
      problem.value = toFormAlert(error)
    } finally {
      // A request replaced by a newer one leaves the state to that one.
      if (controller === own) {
        loading.value = false
      }
    }
  }

  watch(() => historyQueryKey(query()), load, { immediate: true })

  onBeforeUnmount(() => controller?.abort())

  return { items, total, loading, problem, reload: load }
}
