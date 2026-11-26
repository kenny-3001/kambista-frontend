import type { NavigationGuardWithThis, RouteLocationRaw } from 'vue-router'

export const LOGIN_PATH = '/login'
/** Where a logged-in user lands by default. */
export const HOME_PATH = '/cambiar'

/** What the guard needs from the session. */
export interface GuardSession {
  restore(): Promise<void>
  readonly isAuthenticated: boolean
}

/**
 * Routes with `meta.requiresAuth` need a session; routes with
 * `meta.guestOnly` (login, register) are skipped once logged in.
 */
export function createAuthGuard(session: GuardSession): NavigationGuardWithThis<undefined> {
  return async (to): Promise<true | RouteLocationRaw> => {
    // After a reload, wait until the stored session has been resumed.
    await session.restore()

    if (to.meta.requiresAuth && !session.isAuthenticated) {
      return {
        path: LOGIN_PATH,
        query: to.fullPath === HOME_PATH ? {} : { redirect: to.fullPath },
      }
    }
    if (to.meta.guestOnly && session.isAuthenticated) {
      return safeRedirect(to.query.redirect)
    }
    return true
  }
}

/**
 * Only paths inside the app are accepted as a destination after login, so a
 * crafted link cannot send the user to another site.
 */
export function safeRedirect(value: unknown): string {
  return typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\')
    ? value
    : HOME_PATH
}
