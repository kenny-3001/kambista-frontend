const DEFAULT_API_URL = 'http://localhost:3000/v1'

export interface AppConfig {
  /** Base URL of the API without a trailing slash, e.g. http://localhost:3000/v1 */
  apiUrl: string
}

/**
 * Reads the app configuration from Vite's environment variables. A missing
 * API URL falls back to the backend's local default; a malformed one stops
 * the app with a clear message instead of failing on the first request.
 */
export function readConfig(env: ImportMetaEnv): AppConfig {
  const raw = env.VITE_API_URL?.trim() || DEFAULT_API_URL

  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error(`VITE_API_URL no es una URL válida: "${raw}"`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`VITE_API_URL debe usar http o https: "${raw}"`)
  }

  return { apiUrl: raw.replace(/\/+$/, '') }
}

export const config = readConfig(import.meta.env)
