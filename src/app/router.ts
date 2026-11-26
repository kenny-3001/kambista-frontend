import { createRouter, type RouteRecordRaw, type RouterHistory } from 'vue-router'

declare module 'vue-router' {
  interface RouteMeta {
    /** Shown in the browser tab as "<title> · Kambista". */
    title?: string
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

/** Builds the app router; tests pass an in-memory history. */
export function createAppRouter(history: RouterHistory) {
  const router = createRouter({ history, routes })

  router.afterEach((to) => {
    document.title = to.meta.title ? `${to.meta.title} · ${APP_NAME}` : APP_NAME
  })

  return router
}
