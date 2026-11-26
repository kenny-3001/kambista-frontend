import '@fontsource-variable/inter'
import './assets/main.css'

import { createPinia } from 'pinia'
import { createApp } from 'vue'
import { createWebHistory } from 'vue-router'

import App from './app/App.vue'
import { createAppRouter } from './app/router'

const app = createApp(App)

app.use(createPinia())
app.use(createAppRouter(createWebHistory(import.meta.env.BASE_URL)))

app.mount('#app')
