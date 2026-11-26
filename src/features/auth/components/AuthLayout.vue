<script setup lang="ts">
import BrandMark from '@/shared/ui/BrandMark.vue'
</script>

<template>
  <main class="flex min-h-screen flex-col items-center justify-center gap-7 px-4 py-10">
    <BrandMark size="lg" />
    <div
      class="flex w-full max-w-[400px] flex-col gap-5 rounded-xl border border-line bg-surface p-6 sm:p-8"
    >
      <slot />
    </div>
    <p class="text-center text-xs text-muted">
      Tipo de cambio oficial de SUNAT, actualizado cada 30 segundos.
    </p>
  </main>
</template>
