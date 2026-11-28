<script setup lang="ts">
import { computed, ref } from 'vue'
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
import { passwordRequirements, validateRegister, type RegisterForm } from '../validation'

const session = useSessionStore()
const router = useRouter()

const form = useForm<RegisterForm>(
  { nombre: '', email: '', password: '', confirmacion: '' },
  validateRegister,
)
const fieldIds: Record<keyof RegisterForm, string> = {
  nombre: 'register-name',
  email: 'register-email',
  password: 'register-password',
  confirmacion: 'register-password-confirm',
}

/**
 * The rules, ticked off while typing. Always on screen and of fixed height,
 * so nothing moves under the pointer; once the form was sent with an
 * invalid password, the ones still missing turn red.
 */
const requirements = computed(() => passwordRequirements(form.values.password))
const showMissing = computed(() => Boolean(form.errors.value.password))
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
      <p class="text-sm text-muted">Con tu cuenta registras cambios y consultas tu historial.</p>
    </div>

    <AlertMessage v-if="failure" :tone="failure.tone">{{ failure.message }}</AlertMessage>

    <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <FormField
        :id="fieldIds.nombre"
        v-model="form.values.nombre"
        floating
        label="Nombre completo"
        autocomplete="name"
        icon="user"
        :error="form.errors.value.nombre"
      />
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
      <div class="flex flex-col gap-2">
        <FormField
          :id="fieldIds.password"
          v-model="form.values.password"
          floating
          label="Contraseña"
          type="password"
          autocomplete="new-password"
          icon="lock"
          no-spaces
          revealable
          described-by="register-password-rules"
          :error="form.errors.value.password"
        />
        <ul id="register-password-rules" class="flex flex-col gap-1 text-[13px]">
          <li
            v-for="rule in requirements"
            :key="rule.id"
            :data-met="rule.met || undefined"
            class="flex items-center gap-2 transition-colors duration-200"
            :class="rule.met ? 'text-brand-ink' : showMissing ? 'text-danger' : 'text-muted'"
          >
            <span
              class="flex size-4 flex-none items-center justify-center rounded-full transition-colors duration-200"
              :class="rule.met ? 'bg-brand text-on-brand' : 'border border-current'"
              aria-hidden="true"
            >
              <svg
                v-if="rule.met"
                class="size-3"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="3"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            {{ rule.label }}
            <span class="sr-only">{{ rule.met ? '(cumplido)' : '(pendiente)' }}</span>
          </li>
        </ul>
      </div>
      <FormField
        :id="fieldIds.confirmacion"
        v-model="form.values.confirmacion"
        floating
        label="Confirmar contraseña"
        type="password"
        autocomplete="new-password"
        icon="lock"
        no-spaces
        revealable
        :error="form.errors.value.confirmacion"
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
          <circle cx="9" cy="8" r="4" />
          <path d="M2 21a7 7 0 0 1 14 0M19 8v6M16 11h6" />
        </svg>
        {{ submitting ? 'Creando cuenta…' : 'Crear cuenta' }}
      </AppButton>
    </form>

    <p class="text-center text-sm text-muted">
      ¿Ya tienes cuenta?
      <RouterLink
        to="/login"
        class="inline-flex min-h-11 items-center px-1 font-semibold text-brand hover:text-brand-hover"
      >
        Inicia sesión
      </RouterLink>
    </p>
  </AuthLayout>
</template>
