<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, RouterView } from 'vue-router'

import { useSessionStore } from '@/features/auth/stores/session'
import AppButton from '@/shared/ui/AppButton.vue'
import BrandMark from '@/shared/ui/BrandMark.vue'
import ThemeToggle from '@/shared/ui/ThemeToggle.vue'

import { focusPageHeading } from './focus-on-navigation'

const session = useSessionStore()
const loggingOut = ref(false)

const links = [
  { to: '/cambiar', label: 'Cambiar' },
  { to: '/historial', label: 'Historial' },
]

// The redirect to the login happens when the session ends (App.vue).
async function logout() {
  loggingOut.value = true
  await session.logout()
}
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <!-- First stop of the Tab key: skips the header and its links. -->
    <a
      href="#contenido"
      class="sr-only rounded-lg bg-surface text-sm font-semibold text-brand shadow-md focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-10 focus:px-4 focus:py-2.5"
      @click.prevent="focusPageHeading"
    >
      Saltar al contenido
    </a>
    <header class="sticky top-0 z-20 bg-surface shadow-sm">
      <div class="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:h-16 sm:gap-10 sm:px-10">
        <RouterLink
          to="/cambiar"
          class="group/brand flex h-11 items-center rounded-md"
          aria-label="Kambista: ir a cambiar divisas"
        >
          <BrandMark />
        </RouterLink>

        <nav aria-label="Principal" class="hidden h-full gap-1 sm:flex">
          <RouterLink
            v-for="link in links"
            :key="link.to"
            :to="link.to"
            class="flex items-center border-b-2 border-transparent px-3.5 text-[15px] font-medium text-muted transition-colors hover:text-ink aria-[current=page]:border-brand aria-[current=page]:font-semibold aria-[current=page]:text-ink"
          >
            {{ link.label }}
          </RouterLink>
        </nav>

        <div class="ml-auto flex items-center gap-2 sm:gap-4">
          <div v-if="session.user" class="hidden flex-col items-end leading-tight sm:flex">
            <span class="flex items-center gap-2 text-sm font-semibold">
              {{ session.user.name }}
              <span
                v-if="session.isAdmin"
                class="rounded bg-brand-soft px-1.5 py-0.5 text-[11px] font-semibold text-brand-ink"
              >
                ADMIN
              </span>
            </span>
            <span class="text-xs text-muted">{{ session.user.email }}</span>
          </div>
          <ThemeToggle />
          <AppButton variant="secondary" :loading="loggingOut" @click="logout">
            <svg
              v-if="!loggingOut"
              class="size-4 transition-transform duration-200 ease-out group-hover/btn:translate-x-0.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
            </svg>
            <span class="sr-only sm:not-sr-only">Cerrar sesión</span>
          </AppButton>
        </div>
      </div>

      <nav aria-label="Principal" class="flex px-2 sm:hidden">
        <RouterLink
          v-for="link in links"
          :key="link.to"
          :to="link.to"
          class="flex h-11 flex-1 items-center justify-center border-b-2 border-transparent text-[15px] font-medium text-muted transition-colors aria-[current=page]:border-brand aria-[current=page]:font-semibold aria-[current=page]:text-ink"
        >
          {{ link.label }}
        </RouterLink>
      </nav>
    </header>

    <main id="contenido" class="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-10 sm:py-10">
      <!-- Keyed by path: each page fades in; the focus move still finds the new heading. -->
      <RouterView v-slot="{ Component, route }">
        <component :is="Component" :key="route.path" class="animate-fade" />
      </RouterView>
    </main>
  </div>
</template>
