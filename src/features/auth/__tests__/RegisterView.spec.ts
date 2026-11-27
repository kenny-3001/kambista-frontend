import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { apiError, json, mockApi } from '@/__tests__/fake-fetch'
import { API_USER, apiSession, renderApp } from '@/__tests__/render-app'

import { AUTH_MESSAGES } from '../validation'

type Wrapper = Awaited<ReturnType<typeof renderApp>>['wrapper']

async function fillAndSubmit(
  wrapper: Wrapper,
  nombre: string,
  email: string,
  password: string,
  confirmacion = password,
) {
  await wrapper.get('#register-name').setValue(nombre)
  await wrapper.get('#register-email').setValue(email)
  await wrapper.get('#register-password').setValue(password)
  await wrapper.get('#register-password-confirm').setValue(confirmacion)
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

const registered = () => json(201, { usuario: API_USER })

describe('RegisterView', () => {
  enableAutoUnmount(afterEach)

  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const rules = (wrapper: Wrapper) =>
    wrapper.findAll('#register-password-rules li').map((rule) => ({
      text: rule.text(),
      met: rule.attributes('data-met') !== undefined,
    }))

  it('lists the password rules before the user types, read with the field', async () => {
    mockApi({})
    const { wrapper } = await renderApp('/registro')

    expect(wrapper.get('h1').text()).toBe('Crear cuenta')
    expect(rules(wrapper)).toEqual([
      { text: 'Al menos 8 caracteres (pendiente)', met: false },
      { text: 'Al menos una letra (pendiente)', met: false },
      { text: 'Al menos un número (pendiente)', met: false },
    ])
    expect(wrapper.get('#register-password').attributes('aria-describedby')).toBe(
      'register-password-rules',
    )
  })

  it('ticks off each rule while the password is typed', async () => {
    mockApi({})
    const { wrapper } = await renderApp('/registro')

    await wrapper.get('#register-password').setValue('clave')
    expect(rules(wrapper).map((rule) => rule.met)).toEqual([false, true, false])

    await wrapper.get('#register-password').setValue('clave2024')
    expect(rules(wrapper)).toEqual([
      { text: 'Al menos 8 caracteres (cumplido)', met: true },
      { text: 'Al menos una letra (cumplido)', met: true },
      { text: 'Al menos un número (cumplido)', met: true },
    ])
  })

  it('marks in red the rules still missing once the form was sent', async () => {
    mockApi({})
    const { wrapper } = await renderApp('/registro')
    const inRed = () =>
      wrapper
        .findAll('#register-password-rules li')
        .map((rule) => rule.classes().includes('text-danger'))

    await wrapper.get('#register-password').setValue('clave')
    expect(inRed()).toEqual([false, false, false])

    await fillAndSubmit(wrapper, 'Juan Pérez', 'juan@example.com', 'clave')

    expect(inRed()).toEqual([true, false, true])
  })

  it('asks for the password twice and says when they differ', async () => {
    const { requests } = mockApi({})
    const { wrapper } = await renderApp('/registro')

    await fillAndSubmit(wrapper, 'Juan Pérez', 'juan@example.com', 'MiClave2024', 'MiClave2025')

    expect(wrapper.get('label[for="register-password-confirm"]').text()).toBe(
      'Confirmar contraseña',
    )
    expect(wrapper.get('#register-password-confirm-error').text()).toBe(
      AUTH_MESSAGES.confirmationMismatch,
    )
    expect(document.activeElement?.id).toBe('register-password-confirm')
    expect(requests).toHaveLength(0)

    await wrapper.get('#register-password-confirm').setValue('MiClave2024')
    expect(wrapper.find('#register-password-confirm-error').exists()).toBe(false)
  })

  it('points out every empty field without calling the API', async () => {
    const { requests } = mockApi({})
    const { wrapper } = await renderApp('/registro')

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('#register-name-error').text()).toBe(AUTH_MESSAGES.nameRequired)
    expect(wrapper.get('#register-email-error').text()).toBe(AUTH_MESSAGES.emailRequired)
    expect(wrapper.get('#register-password-error').text()).toBe(AUTH_MESSAGES.passwordRequired)
    expect(wrapper.get('#register-password-confirm-error').text()).toBe(
      AUTH_MESSAGES.confirmationRequired,
    )
    expect(document.activeElement?.id).toBe('register-name')
    expect(requests).toHaveLength(0)
  })

  it('applies the same password rules as the server', async () => {
    mockApi({})
    const { wrapper } = await renderApp('/registro')

    await fillAndSubmit(wrapper, 'Juan Pérez', 'juan@example.com', 'corta')
    expect(wrapper.get('#register-password-error').text()).toBe(AUTH_MESSAGES.passwordTooShort)

    await wrapper.get('#register-password').setValue('12345678')
    expect(wrapper.get('#register-password-error').text()).toBe(AUTH_MESSAGES.passwordNoLetter)

    await wrapper.get('#register-password').setValue('contraseña')
    expect(wrapper.get('#register-password-error').text()).toBe(AUTH_MESSAGES.passwordNoDigit)

    await wrapper.get('#register-password').setValue('ñ'.repeat(40) + '1')
    expect(wrapper.get('#register-password-error').text()).toBe(AUTH_MESSAGES.passwordTooLong)
  })

  it('checks the fields on submit, then as the user types', async () => {
    mockApi({})
    const { wrapper } = await renderApp('/registro')

    await wrapper.get('#register-name').setValue('a'.repeat(101))
    await wrapper.get('#register-name').trigger('blur')
    expect(wrapper.find('#register-name-error').exists()).toBe(false)

    await fillAndSubmit(wrapper, 'a'.repeat(101), 'juan', 'corta')
    expect(wrapper.get('#register-name-error').text()).toBe(AUTH_MESSAGES.nameTooLong)
    expect(wrapper.get('#register-email-error').text()).toBe(AUTH_MESSAGES.emailInvalid)
    expect(wrapper.get('#register-password-error').text()).toBe(AUTH_MESSAGES.passwordTooShort)
    // Screen readers announce the error first, then the rules.
    expect(wrapper.get('#register-password').attributes('aria-describedby')).toBe(
      'register-password-error register-password-rules',
    )

    await wrapper.get('#register-name').setValue('Juan Pérez')
    expect(wrapper.find('#register-name-error').exists()).toBe(false)
  })

  it('creates the account, logs in and goes to the exchange page', async () => {
    const { requests } = mockApi({
      'POST /auth/register': registered,
      'POST /auth/login': () => json(200, apiSession()),
    })
    const { wrapper, waitForRoute } = await renderApp('/registro')

    await fillAndSubmit(wrapper, ' Juan Pérez ', ' juan@example.com ', 'MiClave2024')

    expect(requests.map((r) => [r.url.pathname, r.body])).toEqual([
      [
        '/v1/auth/register',
        { nombre: 'Juan Pérez', email: 'juan@example.com', password: 'MiClave2024' },
      ],
      ['/v1/auth/login', { email: 'juan@example.com', password: 'MiClave2024' }],
    ])
    await waitForRoute('/cambiar')
    expect(wrapper.text()).toContain('Juan Pérez')
  })

  it('sends the user to the login if the automatic login fails', async () => {
    mockApi({
      'POST /auth/register': registered,
      'POST /auth/login': () => apiError(503, 'SERVICE_UNAVAILABLE', 'No disponible'),
    })
    const { wrapper, waitForRoute } = await renderApp('/registro')

    await fillAndSubmit(wrapper, 'Juan Pérez', 'juan@example.com', 'MiClave2024')

    await waitForRoute('/login?registered=1')
    expect(wrapper.get('[role="status"]').text()).toBe(
      'Tu cuenta fue creada. Inicia sesión para continuar.',
    )
  })

  it('marks the email when it is already registered, until it is changed', async () => {
    mockApi({
      'POST /auth/register': () =>
        apiError(409, 'EMAIL_ALREADY_REGISTERED', 'Ya existe un usuario registrado con este email'),
    })
    const { wrapper } = await renderApp('/registro')

    await fillAndSubmit(wrapper, 'Juan Pérez', 'juan@example.com', 'MiClave2024')

    expect(wrapper.get('#register-email-error').text()).toBe(
      'Ya existe un usuario registrado con este email',
    )
    expect(document.activeElement?.id).toBe('register-email')

    await wrapper.get('#register-email').setValue('otro@example.com')
    expect(wrapper.find('#register-email-error').exists()).toBe(false)
  })

  it('shows the field errors the server reports', async () => {
    mockApi({
      'POST /auth/register': () =>
        json(400, {
          statusCode: 400,
          error: 'VALIDATION_ERROR',
          message: 'El nombre no puede superar los 100 caracteres',
          details: [{ field: 'nombre', message: 'El nombre no puede superar los 100 caracteres' }],
        }),
    })
    const { wrapper } = await renderApp('/registro')

    await fillAndSubmit(wrapper, 'Juan Pérez', 'juan@example.com', 'MiClave2024')

    expect(wrapper.get('#register-name-error').text()).toBe(
      'El nombre no puede superar los 100 caracteres',
    )
  })

  it('explains any other problem', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline')))
    const { wrapper } = await renderApp('/registro')

    await fillAndSubmit(wrapper, 'Juan Pérez', 'juan@example.com', 'MiClave2024')

    expect(wrapper.get('[role="alert"]').text()).toBe(
      'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
    )
    expect(wrapper.get('button[type="submit"]').attributes()).not.toHaveProperty('disabled')
  })
})
