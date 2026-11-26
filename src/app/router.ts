import { createRouter, type RouteRecordRaw, type RouterHistory } from 'vue-router'

import { createAuthGuard, type GuardSession } from '@/features/auth/auth-guard'

declare module 'vue-router' {
  interface RouteMeta {
    /** Shown in the browser tab as "<title> · Kambista". */
    title?: string
    /** Only reachable with an active session. */
    requiresAuth?: boolean
    /** Only reachable without a session (login, register). */
    guestOnly?: boolean
  }
}

const APP_NAME = 'Kambista'

const routes: RouteRecordRaw[] = [
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('./NotFoundView.vue'),
    meta: { title: 'Página no encontrada' },
  },
]

/** Builds the app router; tests pass an in-memory history and a fake session. */
export function createAppRouter(history: RouterHistory, session: GuardSession) {
  const router = createRouter({ history, routes })

  router.beforeEach(createAuthGuard(session))
  router.afterEach((to) => {
    document.title = to.meta.title ? `${to.meta.title} · ${APP_NAME}` : APP_NAME
  })

  return router
}
