import { http } from '@/shared/api/http'
import type { HttpClient } from '@/shared/api/http-client'
import type { Currency } from '@/shared/money/currency'

/** GET /exchange-rate: the rate in force, with the provider's field names. */
export interface ExchangeRateDto {
  compra: number
  venta: number
  origen: string
  moneda: string
  /** Date published by SUNAT (YYYY-MM-DD). */
  fecha: string
  /** When the API fetched it (ISO 8601). */
  actualizadoEn: string
}

/** A transaction as the API returns it (field names of the statement). */
export interface TransactionDto {
  id: string
  monedaOrigen: Currency
  monedaDestino: Currency
  monto: number
  montoCambiado: number
  tipoCambio: number
  fecha: string
}

export interface CreateTransactionInput {
  monedaOrigen: Currency
  monedaDestino: Currency
  monto: number
}

export function createExchangeApi(client: HttpClient) {
  return {
    async getCurrentRate(signal?: AbortSignal): Promise<ExchangeRateDto> {
      const { data } = await client.get<ExchangeRateDto>('/exchange-rate', { signal })
      return data
    },

    async createTransaction(input: CreateTransactionInput): Promise<TransactionDto> {
      const { data } = await client.post<TransactionDto>('/transactions', { body: input })
      return data
    },
  }
}

export type ExchangeApi = ReturnType<typeof createExchangeApi>

export const exchangeApi = createExchangeApi(http)
