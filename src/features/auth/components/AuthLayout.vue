<script setup lang="ts">
import BrandMark from '@/shared/ui/BrandMark.vue'
import ThemeToggle from '@/shared/ui/ThemeToggle.vue'

const highlights = [
  'Tipo de cambio oficial de SUNAT, siempre vigente',
  'Calcula al instante cuánto recibes',
  'Historial de todas tus operaciones',
]
</script>

<template>
  <div class="relative flex min-h-screen">
    <!-- Brand panel: only where there is room for it. -->
    <aside
      class="relative hidden w-[44%] max-w-[620px] flex-none flex-col justify-between overflow-hidden bg-[#071a2f] p-12 text-white lg:flex xl:p-16"
    >
      <div
        class="pointer-events-none absolute -top-24 -right-24 size-[26rem] animate-float rounded-full bg-accent-from/35 blur-3xl"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute -bottom-32 -left-20 size-[28rem] animate-float rounded-full bg-accent-to/30 blur-3xl [animation-delay:-3.5s]"
        aria-hidden="true"
      />
      <BrandMark size="lg" tone="light" class="relative animate-fade" />

      <div class="relative flex flex-col gap-8">
        <p class="animate-rise text-4xl leading-[1.1] font-bold tracking-tight xl:text-5xl">
          Cambia dólares y soles
          <span class="text-gradient">con confianza.</span>
        </p>
        <ul class="flex flex-col gap-3.5">
          <li
            v-for="(text, index) in highlights"
            :key="text"
            class="flex animate-rise items-center gap-3 text-[15px] text-white/80"
            :style="{ animationDelay: `${180 + index * 110}ms` }"
          >
            <span
              class="flex size-6 flex-none items-center justify-center rounded-full bg-white/10 text-accent-to ring-1 ring-white/15"
              aria-hidden="true"
            >
              <svg
                class="size-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            {{ text }}
          </li>
        </ul>
      </div>

      <p class="relative text-xs text-white/50">© Kambista · Cambio de divisas online</p>
    </aside>

    <main class="relative flex flex-1 flex-col items-center justify-center gap-7 px-4 py-10">
      <div class="absolute top-3 right-3 sm:top-5 sm:right-6">
        <ThemeToggle />
      </div>

      <BrandMark size="lg" class="animate-fade lg:hidden" />
      <div
        class="flex w-full max-w-[420px] animate-rise flex-col gap-5 rounded-2xl bg-surface p-6 shadow-(--elevation-float) [animation-delay:60ms] sm:p-8"
      >
        <slot />
      </div>
      <p class="animate-fade text-center text-xs text-muted [animation-delay:200ms]">
        Tipo de cambio oficial de SUNAT, actualizado cada 30 segundos.
      </p>
    </main>
  </div>
</template>
