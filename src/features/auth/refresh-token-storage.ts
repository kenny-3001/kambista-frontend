const KEY = 'kambista.refreshToken'
/** Id of the user the stored token belongs to. Not secret: it is not a credential. */
const OWNER_KEY = 'kambista.refreshTokenOwner'

/**
 * Keeps the refresh token across reloads, with the id of its user: every tab
 * shares this storage, and a token alone does not tell whether another tab
 * renewed the same session or logged in with another account. The access
 * token is never stored: it lives in memory only.
 *
 * Storage can be unavailable (private mode, blocked site data), so every
 * access is guarded and simply behaves as empty.
 */
export const refreshTokenStorage = {
  key: KEY,
  ownerKey: OWNER_KEY,

  get(): string | null {
    try {
      return localStorage.getItem(KEY)
    } catch {
      return null
    }
  },

  /** The user the stored token belongs to; null when unknown. */
  owner(): string | null {
    try {
      return localStorage.getItem(OWNER_KEY)
    } catch {
      return null
    }
  },

  set(token: string, ownerId: string): void {
    try {
      localStorage.setItem(OWNER_KEY, ownerId)
      localStorage.setItem(KEY, token)
    } catch {
      // Without storage the session still works until the page is reloaded.
    }
  },

  clear(): void {
    try {
      localStorage.removeItem(KEY)
      localStorage.removeItem(OWNER_KEY)
    } catch {
      // Nothing stored, nothing to clear.
    }
  },
}
