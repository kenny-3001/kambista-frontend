import type { TransactionDto } from '@/features/exchange/api/exchange-api'
import { http } from '@/shared/api/http'
import type { HttpClient } from '@/shared/api/http-client'

export const TOTAL_COUNT_HEADER = 'X-Total-Count'

export interface HistoryRequest {
  startDate: string
  endDate: string
  /** Only honored by the API for admins. */
  userId?: string
  page: number
  limit: number
}

export interface HistoryPage {
  items: TransactionDto[]
  /** Transactions in the whole range, across every page. */
  total: number
}

export function createHistoryApi(client: HttpClient) {
  return {
    /** GET /transactions/history: one page, newest first. */
    async getHistory(request: HistoryRequest, signal?: AbortSignal): Promise<HistoryPage> {
      const { data, headers } = await client.get<TransactionDto[]>('/transactions/history', {
        query: { ...request },
        signal,
      })
      const header = headers.get(TOTAL_COUNT_HEADER)
      const total = header === null ? NaN : Number(header)
      // Without the header, what arrived is all there is to show.
      return { items: data, total: Number.isInteger(total) && total >= 0 ? total : data.length }
    },
  }
}

export type HistoryApi = ReturnType<typeof createHistoryApi>

export const historyApi = createHistoryApi(http)
