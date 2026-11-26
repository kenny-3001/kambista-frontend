const KEY = 'kambista.refreshToken'

/**
 * Keeps the refresh token across reloads. The access token is never stored:
 * it lives in memory only. Storage can be unavailable (private mode, blocked
 * site data), so every access is guarded and simply behaves as empty.
 */
export const refreshTokenStorage = {
  key: KEY,

  get(): string | null {
    try {
      return localStorage.getItem(KEY)
    } catch {
      return null
    }
  },

  set(token: string): void {
    try {
      localStorage.setItem(KEY, token)
    } catch {
      // Without storage the session still works until the page is reloaded.
    }
  },

  clear(): void {
    try {
      localStorage.removeItem(KEY)
    } catch {
      // Nothing stored, nothing to clear.
    }
  },
}
