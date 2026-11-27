import '@fontsource-variable/inter'
import './assets/main.css'

import { createPinia } from 'pinia'
import { createApp } from 'vue'
import { createWebHistory } from 'vue-router'

import { connectSession } from './features/auth/connect-session'
import { useSessionStore } from './features/auth/stores/session'
import { http } from './shared/api/http'
import { initTheme } from './shared/theme/use-theme'
import App from './app/App.vue'
import { createAppRouter } from './app/router'

initTheme()

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)

const session = useSessionStore(pinia)
connectSession(http, session)
session.syncAcrossTabs()

app.use(createAppRouter(createWebHistory(import.meta.env.BASE_URL), session))

app.mount('#app')
