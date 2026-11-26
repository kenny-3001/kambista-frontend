import { createRouter, type RouteRecordRaw, type RouterHistory } from 'vue-router'

import { createAuthGuard, HOME_PATH, type GuardSession } from '@/features/auth/auth-guard'

import { focusPageOnNavigation } from './focus-on-navigation'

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
  { path: '/', redirect: HOME_PATH },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/features/auth/views/LoginView.vue'),
    meta: { title: 'Iniciar sesión', guestOnly: true },
  },
  {
    path: '/registro',
    name: 'register',
    component: () => import('@/features/auth/views/RegisterView.vue'),
    meta: { title: 'Crear cuenta', guestOnly: true },
  },
  {
    // Every business page shares the header with navigation and logout.
    path: '/',
    component: () => import('./AppShell.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: 'cambiar',
        name: 'exchange',
        component: () => import('@/features/exchange/views/ExchangeView.vue'),
        meta: { title: 'Cambiar divisas' },
      },
      {
        path: 'historial',
        name: 'history',
        component: () => import('@/features/history/views/HistoryView.vue'),
        meta: { title: 'Historial' },
      },
    ],
  },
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
  focusPageOnNavigation(router)

  return router
}
