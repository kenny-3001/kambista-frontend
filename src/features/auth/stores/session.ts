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
    refreshTokenStorage.set(session.refresh_token)
    sessionExpired.value = false
  }

  /** Forgets the session in memory; storage is left as it is. */
  function forget(): void {
    generation += 1
    accessToken.value = null
    user.value = null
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
    const token = refreshTokenStorage.get()
    end(false)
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
    if (accessToken.value !== null || refreshTokenStorage.get() !== null) {
      end(true)
    }
  }

  function acknowledgeExpired(): void {
    sessionExpired.value = false
  }

  /** Logging out in another tab logs out this one too. */
  function syncAcrossTabs(target: Window = window): void {
    target.addEventListener('storage', (event) => {
      const tokenChanged = event.key === refreshTokenStorage.key || event.key === null
      if (tokenChanged && !refreshTokenStorage.get() && isAuthenticated.value) {
        forget()
      }
    })
  }

  return {
    user,
    accessToken,
    sessionExpired,
    isAuthenticated,
    isAdmin,
    login,
    refresh,
    restore,
    logout,
    expire,
    acknowledgeExpired,
    syncAcrossTabs,
  }
})

export type SessionStore = ReturnType<typeof useSessionStore>
