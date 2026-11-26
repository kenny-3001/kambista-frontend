<script setup lang="ts">
import { RouterView } from 'vue-router'

import { useSessionRedirect } from '@/features/auth/use-session-redirect'

useSessionRedirect()
</script>

<template>
  <RouterView />
</template>
