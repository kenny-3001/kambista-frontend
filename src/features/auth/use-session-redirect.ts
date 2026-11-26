import { watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { LOGIN_PATH } from './auth-guard'
import { useSessionStore } from './stores/session'

/**
 * Takes the user to the login as soon as the session ends while they are on
 * a protected page. After an expiry they come back to the same page; after a
 * logout (here or in another tab) they start fresh.
 */
export function useSessionRedirect(): void {
  const session = useSessionStore()
  const route = useRoute()
  const router = useRouter()

  watch(
    () => session.isAuthenticated,
    (authenticated, wasAuthenticated) => {
      if (wasAuthenticated && !authenticated && route.meta.requiresAuth) {
        void router.replace(
          session.sessionExpired
            ? { path: LOGIN_PATH, query: { redirect: route.fullPath } }
            : { path: LOGIN_PATH },
        )
      }
    },
  )
}
