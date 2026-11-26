import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { isApiError } from '@/shared/api/api-error'

import { authApi, type SessionDto } from '../api/auth-api'
import { withRefreshLock } from '../refresh-lock'
import { refreshTokenStorage } from '../refresh-token-storage'
import { toSessionUser, type SessionUser } from '../session-user'

export const useSessionStore = defineStore('session', () => {
  const user = ref<SessionUser | null>(null)
  /** In memory only: never written to storage. */
  const accessToken = ref<string | null>(null)
  /** Set when the session ended on its own, so the login can explain why. */
  const sessionExpired = ref(false)
  /** Set when another tab logged in with a different account, ending this one. */
  const replacedByOtherAccount = ref(false)

  const isAuthenticated = computed(() => user.value !== null && accessToken.value !== null)
  const isAdmin = computed(() => user.value?.role === 'admin')

  let restoring: Promise<void> | null = null
  let refreshing: Promise<boolean> | null = null
  /**
   * Changes whenever the session is replaced or closed here (login, logout,
   * expiry, logout in another tab). A renewal that was waiting for the server
   * meanwhile must not bring back the session it belonged to.
   */
  let generation = 0

  function start(session: SessionDto): void {
    accessToken.value = session.access_token
    user.value = toSessionUser(session.usuario)
    refreshTokenStorage.set(session.refresh_token, session.usuario.id)
    sessionExpired.value = false
    replacedByOtherAccount.value = false
  }

  /** Forgets the session in memory; storage is left as it is. */
  function forget(): void {
    generation += 1
    accessToken.value = null
    user.value = null
  }

  /**
   * Another tab logged in with a different account. Every tab shares the
   * stored session, so this one leaves its own: otherwise it would go on
   * acting as one user with the other user's session.
   */
  function leaveForOtherAccount(): void {
    forget()
    replacedByOtherAccount.value = true
  }

  /** Closes the session here. */
  function end(expired: boolean): void {
    forget()
    refreshTokenStorage.clear()
    sessionExpired.value = expired
  }

  async function login(email: string, password: string): Promise<void> {
    const session = await authApi.login(email, password)
    generation += 1
    start(session)
  }

  /**
   * Renews the session with the stored refresh token. Concurrent callers
   * share one renewal: each refresh token works only once, so renewing it
   * twice would look like a stolen token to the server.
   */
  function refresh(): Promise<boolean> {
    refreshing ??= withRefreshLock(renew).finally(() => {
      refreshing = null
    })
    return refreshing
  }

  async function renew(): Promise<boolean> {
    const startedAt = generation
    // Read inside the lock: another tab may have just rotated it.
    const token = refreshTokenStorage.get()
    if (!token) {
      // Logged out in another tab: nothing to renew, nothing expired.
      if (isAuthenticated.value) {
        forget()
      }
      return false
    }

    let renewed: SessionDto
    try {
      renewed = await authApi.refresh(token)
    } catch (error) {
      // Rejected by the server: that session is over. Anything else (being
      // offline) keeps the token so a later attempt can still renew it.
      if (isApiError(error) && error.status === 401) {
        if (generation === startedAt) {
          end(true)
        }
        return isAuthenticated.value
      }
      throw error
    }

    if (generation !== startedAt) {
      // The session changed while waiting (e.g. the user logged out): drop
      // the renewed one and close it on the server too.
      authApi.logout(renewed.refresh_token).catch(() => {})
      return isAuthenticated.value
    }
    if (user.value && renewed.usuario.id !== user.value.id) {
      // The stored token was another account's (logged in from another tab).
      // The server rotated it: hand the new one back to that session, leave
      // this one, and let nothing be sent again in the other user's name.
      refreshTokenStorage.set(renewed.refresh_token, renewed.usuario.id)
      leaveForOtherAccount()
      return false
    }
    start(renewed)
    return true
  }

  /** Resumes the session after a reload. Runs once; later calls wait for it. */
  function restore(): Promise<void> {
    restoring ??= (async () => {
      if (!refreshTokenStorage.get()) {
        return
      }
      try {
        await refresh()
      } catch {
        // Server unreachable: start logged out; logging in still works.
      }
    })()
    return restoring
  }

  async function logout(): Promise<void> {
    const ownId = user.value?.id
    forget()
    sessionExpired.value = false
    replacedByOtherAccount.value = false
    // Under the lock: a renewal running in another tab may be about to store
    // a newer token of this session, which must be the one closed.
    const token = await withRefreshLock(async () => {
      const owner = refreshTokenStorage.owner()
      // Never close the session of another account logged in from another tab.
      if (owner !== null && ownId !== undefined && owner !== ownId) {
        return null
      }
      const stored = refreshTokenStorage.get()
      refreshTokenStorage.clear()
      return stored
    })
    if (token) {
      try {
        await authApi.logout(token)
      } catch {
        // The session is already closed here; the server token expires anyway.
      }
    }
  }

  /**
   * The server no longer accepts this session (renewal rejected). Does
   * nothing if the session was already closed here, e.g. by a logout.
   */
  function expire(): void {
    if (accessToken.value !== null) {
      end(true)
    }
  }

  /**
   * Follows the other tabs: a logout there logs out this one, and a login
   * with another account there ends this one (see leaveForOtherAccount).
   */
  function syncAcrossTabs(target: Window = window): void {
    target.addEventListener('storage', (event) => {
      const keys = [refreshTokenStorage.key, refreshTokenStorage.ownerKey, null]
      if (!keys.includes(event.key) || !isAuthenticated.value) return
      if (!refreshTokenStorage.get()) {
        forget()
        return
      }
      const owner = refreshTokenStorage.owner()
      if (owner !== null && owner !== user.value?.id) {
        leaveForOtherAccount()
      }
    })
  }

  return {
    user,
    accessToken,
    sessionExpired,
    replacedByOtherAccount,
    isAuthenticated,
    isAdmin,
    login,
    refresh,
    restore,
    logout,
    expire,
    syncAcrossTabs,
  }
})

export type SessionStore = ReturnType<typeof useSessionStore>
