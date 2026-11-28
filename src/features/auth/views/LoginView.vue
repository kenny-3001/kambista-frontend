<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { isApiError } from '@/shared/api/api-error'
import { useForm } from '@/shared/forms/use-form'
import AlertMessage from '@/shared/ui/AlertMessage.vue'
import AppButton from '@/shared/ui/AppButton.vue'
import { toFormAlert, type FormAlert } from '@/shared/ui/alert'
import FormField from '@/shared/ui/FormField.vue'

import { safeRedirect } from '../auth-guard'
import AuthLayout from '../components/AuthLayout.vue'
import { useSessionStore } from '../stores/session'
import { type LoginForm, loginPassword, validateLogin } from '../validation'

const session = useSessionStore()
const route = useRoute()
const router = useRouter()

const form = useForm<LoginForm>({ email: '', password: '' }, validateLogin)
const fieldIds: Record<keyof LoginForm, string> = {
  email: 'login-email',
  password: 'login-password',
}
const failure = ref<FormAlert | null>(null)
const submitting = ref(false)

/** Explains why the user is here, until something else needs saying. */
const notice = computed<FormAlert | null>(() => {
  if (session.replacedByOtherAccount) {
    return { tone: 'warning', message: 'Se inició sesión con otra cuenta en otra pestaña.' }
  }
  if (session.sessionExpired) {
    return { tone: 'warning', message: 'Tu sesión expiró. Inicia sesión nuevamente.' }
  }
  if (route.query.registered === '1') {
    return { tone: 'success', message: 'Tu cuenta fue creada. Inicia sesión para continuar.' }
  }
  return null
})

async function submit() {
  failure.value = null
  if (!form.validateAll()) {
    await form.focusFirstInvalid(fieldIds)
    return
  }

  submitting.value = true
  try {
    await session.login(form.values.email.trim(), loginPassword(form.values.password))
    await router.replace(safeRedirect(route.query.redirect))
  } catch (error) {
    if (isApiError(error) && error.code === 'VALIDATION_ERROR' && form.applyServerErrors(error)) {
      await form.focusFirstInvalid(fieldIds)
      return
    }
    failure.value = toFormAlert(error)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <AuthLayout>
    <div class="flex flex-col gap-1.5">
      <h1 class="text-2xl font-bold tracking-tight">Iniciar sesión</h1>
      <p class="text-sm text-muted">Ingresa para cambiar dólares y soles.</p>
    </div>

    <AlertMessage v-if="failure" :tone="failure.tone">{{ failure.message }}</AlertMessage>
    <AlertMessage v-else-if="notice" :tone="notice.tone">{{ notice.message }}</AlertMessage>

    <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <FormField
        :id="fieldIds.email"
        v-model="form.values.email"
        floating
        label="Email"
        type="email"
        autocomplete="email"
        icon="mail"
        no-spaces
        :error="form.errors.value.email"
      />
      <FormField
        :id="fieldIds.password"
        v-model="form.values.password"
        floating
        label="Contraseña"
        type="password"
        autocomplete="current-password"
        icon="lock"
        no-spaces
        revealable
        :error="form.errors.value.password"
      />
      <AppButton type="submit" class="mt-1" :loading="submitting">
        <svg
          v-if="!submitting"
          class="size-4.5 transition-transform duration-200 ease-out group-hover/btn:translate-x-0.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
        </svg>
        {{ submitting ? 'Ingresando…' : 'Ingresar' }}
      </AppButton>
    </form>

    <p class="text-center text-sm text-muted">
      ¿No tienes cuenta?
      <RouterLink
        to="/registro"
        class="inline-flex min-h-11 items-center px-1 font-semibold text-brand hover:text-brand-hover"
      >
        Regístrate
      </RouterLink>
    </p>
  </AuthLayout>
</template>
