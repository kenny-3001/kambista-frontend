<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import { isApiError } from '@/shared/api/api-error'
import { useForm } from '@/shared/forms/use-form'
import AlertMessage from '@/shared/ui/AlertMessage.vue'
import AppButton from '@/shared/ui/AppButton.vue'
import { toFormAlert, type FormAlert } from '@/shared/ui/alert'
import FormField from '@/shared/ui/FormField.vue'

import { authApi } from '../api/auth-api'
import { HOME_PATH, LOGIN_PATH } from '../auth-guard'
import AuthLayout from '../components/AuthLayout.vue'
import { useSessionStore } from '../stores/session'
import { validateRegister, type RegisterForm } from '../validation'

const session = useSessionStore()
const router = useRouter()

const form = useForm<RegisterForm>({ nombre: '', email: '', password: '' }, validateRegister)
const fieldIds: Record<keyof RegisterForm, string> = {
  nombre: 'register-name',
  email: 'register-email',
  password: 'register-password',
}
const failure = ref<FormAlert | null>(null)
const submitting = ref(false)

async function submit() {
  failure.value = null
  if (!form.validateAll()) {
    await form.focusFirstInvalid(fieldIds)
    return
  }

  const email = form.values.email.trim()
  const password = form.values.password
  submitting.value = true
  try {
    await authApi.register({ nombre: form.values.nombre.trim(), email, password })
  } catch (error) {
    submitting.value = false
    if (isApiError(error) && error.code === 'EMAIL_ALREADY_REGISTERED') {
      form.setServerError('email', error.message)
      await form.focusFirstInvalid(fieldIds)
    } else if (
      isApiError(error) &&
      error.code === 'VALIDATION_ERROR' &&
      form.applyServerErrors(error)
    ) {
      await form.focusFirstInvalid(fieldIds)
    } else {
      failure.value = toFormAlert(error)
    }
    return
  }

  // The account exists: log in right away instead of asking for the
  // password again. If that fails, the login page takes over.
  try {
    await session.login(email, password)
    await router.replace(HOME_PATH)
  } catch {
    await router.replace({ path: LOGIN_PATH, query: { registered: '1' } })
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <AuthLayout>
    <div class="flex flex-col gap-1.5">
      <h1 class="text-2xl font-bold tracking-tight">Crear cuenta</h1>
      <p class="text-sm text-muted">Solo toma un minuto.</p>
    </div>

    <AlertMessage v-if="failure" :tone="failure.tone">{{ failure.message }}</AlertMessage>

    <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <FormField
        :id="fieldIds.nombre"
        v-model="form.values.nombre"
        label="Nombre completo"
        autocomplete="name"
        :error="form.errors.value.nombre"
        @blur="form.validateField('nombre')"
      />
      <FormField
        :id="fieldIds.email"
        v-model="form.values.email"
        label="Email"
        type="email"
        autocomplete="email"
        :error="form.errors.value.email"
        @blur="form.validateField('email')"
      />
      <FormField
        :id="fieldIds.password"
        v-model="form.values.password"
        label="Contraseña"
        type="password"
        autocomplete="new-password"
        hint="Mínimo 8 caracteres."
        revealable
        :error="form.errors.value.password"
        @blur="form.validateField('password')"
      />
      <AppButton type="submit" class="mt-1" :loading="submitting">
        {{ submitting ? 'Creando cuenta…' : 'Crear cuenta' }}
      </AppButton>
    </form>

    <p class="text-center text-sm text-muted">
      ¿Ya tienes cuenta?
      <RouterLink to="/login" class="font-semibold text-brand hover:text-brand-hover">
        Inicia sesión
      </RouterLink>
    </p>
  </AuthLayout>
</template>
