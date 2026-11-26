<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <main class="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
    <p class="text-sm font-semibold tracking-widest text-muted uppercase">Error 404</p>
    <h1 class="text-3xl font-bold tracking-tight">Página no encontrada</h1>
    <p class="max-w-sm text-muted">La dirección no existe o fue movida.</p>
    <RouterLink
      to="/"
      class="mt-2 inline-flex h-11 items-center rounded-lg bg-brand px-5 font-semibold text-white hover:bg-brand-hover"
    >
      Volver al inicio
    </RouterLink>
  </main>
</template>
