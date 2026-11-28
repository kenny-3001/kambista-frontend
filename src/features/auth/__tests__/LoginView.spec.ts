import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { apiError, json, mockApi } from '@/__tests__/fake-fetch'
import { apiSession, renderApp } from '@/__tests__/render-app'

import { AUTH_MESSAGES } from '../validation'

async function fillAndSubmit(
  wrapper: Awaited<ReturnType<typeof renderApp>>['wrapper'],
  email: string,
  password: string,
) {
  await wrapper.get('#login-email').setValue(email)
  await wrapper.get('#login-password').setValue(password)
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

describe('LoginView', () => {
  enableAutoUnmount(afterEach)

  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('is where visitors without a session land', async () => {
    mockApi({})
    const { router, wrapper } = await renderApp('/')

    expect(router.currentRoute.value.fullPath).toBe('/login')
    expect(wrapper.get('h1').text()).toBe('Iniciar sesión')
    expect(document.title).toBe('Iniciar sesión · Kambista')
  })

  it('points out empty fields without calling the API, focusing the first one', async () => {
    const { requests } = mockApi({})
    const { wrapper } = await renderApp('/login')

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('#login-email-error').text()).toBe(AUTH_MESSAGES.emailRequired)
    expect(wrapper.get('#login-password-error').text()).toBe(AUTH_MESSAGES.passwordRequired)
    expect(wrapper.get('#login-email').attributes()).toMatchObject({
      'aria-invalid': 'true',
      'aria-describedby': 'login-email-error',
    })
    expect(document.activeElement?.id).toBe('login-email')
    expect(requests).toHaveLength(0)
  })

  it('rejects a malformed email before calling the API', async () => {
    const { requests } = mockApi({})
    const { wrapper } = await renderApp('/login')

    await fillAndSubmit(wrapper, 'juan@example', 'MiClave2024')

    expect(wrapper.get('#login-email-error').text()).toBe(AUTH_MESSAGES.emailInvalid)
    expect(requests).toHaveLength(0)
  })

  it('does not show errors when leaving a field, so the button never moves under the pointer', async () => {
    mockApi({})
    const { wrapper } = await renderApp('/login')

    await wrapper.get('#login-email').setValue('juan@')
    await wrapper.get('#login-email').trigger('blur')

    expect(wrapper.find('#login-email-error').exists()).toBe(false)
  })

  it('logs in and goes to the exchange page', async () => {
    const { requests } = mockApi({ 'POST /auth/login': () => json(200, apiSession()) })
    const { wrapper, waitForRoute } = await renderApp('/login')

    // Spaces are ignored in both fields: they never reach them.
    await fillAndSubmit(wrapper, '  juan@example.com ', ' MiClave 2024 ')
    expect((wrapper.get('#login-email').element as HTMLInputElement).value).toBe('juan@example.com')
    expect((wrapper.get('#login-password').element as HTMLInputElement).value).toBe('MiClave2024')

    expect(requests[0]?.body).toEqual({ email: 'juan@example.com', password: 'MiClave2024' })
    await waitForRoute('/cambiar')
    expect(wrapper.text()).toContain('Juan Pérez')
  })

  it('returns to the page the user wanted to see', async () => {
    mockApi({ 'POST /auth/login': () => json(200, apiSession()) })
    // A full address, with several parameters, comes back intact.
    const target = '/historial?startDate=2026-11-01&endDate=2026-11-10&page=2'
    const { router, wrapper, waitForRoute } = await renderApp(target)
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe(target)

    await fillAndSubmit(wrapper, 'juan@example.com', 'MiClave2024')

    await waitForRoute(target)
  })

  it('ignores a redirect to another site', async () => {
    mockApi({ 'POST /auth/login': () => json(200, apiSession()) })
    const { wrapper, waitForRoute } = await renderApp('/login?redirect=//evil.example')

    await fillAndSubmit(wrapper, 'juan@example.com', 'MiClave2024')

    await waitForRoute('/cambiar')
    expect(wrapper.get('main h1').text()).toBe('Cambiar divisas')
  })

  it('explains wrong credentials and keeps the user on the page', async () => {
    mockApi({
      'POST /auth/login': () =>
        apiError(401, 'INVALID_CREDENTIALS', 'Email o contraseña incorrectos'),
    })
    const { router, wrapper } = await renderApp('/login')

    await fillAndSubmit(wrapper, 'juan@example.com', 'incorrecta')

    expect(wrapper.get('[role="alert"]').text()).toBe('Email o contraseña incorrectos')
    expect(router.currentRoute.value.fullPath).toBe('/login')
  })

  it('tells how long to wait after too many failed attempts', async () => {
    mockApi({
      'POST /auth/login': () =>
        json(
          429,
          {
            statusCode: 429,
            error: 'TOO_MANY_LOGIN_ATTEMPTS',
            message: 'Demasiados intentos fallidos. Intenta nuevamente en 15 minutos.',
          },
          { 'Retry-After': '900' },
        ),
    })
    const { wrapper } = await renderApp('/login')

    await fillAndSubmit(wrapper, 'juan@example.com', 'incorrecta')

    expect(wrapper.get('[role="status"]').text()).toBe(
      'Demasiados intentos fallidos. Intenta nuevamente en 15 minutos.',
    )
  })

  it('says when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline')))
    const { wrapper } = await renderApp('/login')

    await fillAndSubmit(wrapper, 'juan@example.com', 'MiClave2024')

    expect(wrapper.get('[role="alert"]').text()).toBe(
      'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
    )
  })

  it('shows the field errors the server reports', async () => {
    mockApi({
      'POST /auth/login': () =>
        json(400, {
          statusCode: 400,
          error: 'VALIDATION_ERROR',
          message: 'El email no tiene un formato válido',
          details: [{ field: 'email', message: 'El email no tiene un formato válido' }],
        }),
    })
    const { wrapper } = await renderApp('/login')

    await fillAndSubmit(wrapper, 'juan@ejemplo.c', 'MiClave2024')

    expect(wrapper.get('#login-email-error').text()).toBe('El email no tiene un formato válido')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('blocks new submissions while logging in', async () => {
    let answer: (response: Response) => void = () => {}
    mockApi({
      'POST /auth/login': () =>
        new Promise<Response>((resolve) => {
          answer = resolve
        }),
    })
    const { wrapper } = await renderApp('/login')

    await wrapper.get('#login-email').setValue('juan@example.com')
    await wrapper.get('#login-password').setValue('MiClave2024')
    await wrapper.get('form').trigger('submit')

    const button = wrapper.get('button[type="submit"]')
    expect(button.text()).toBe('Ingresando…')
    expect(button.attributes()).toHaveProperty('disabled')
    expect(button.attributes('aria-busy')).toBe('true')
    // The spinner takes the place of the icon.
    expect(button.findAll('svg')).toHaveLength(1)
    expect(button.get('svg').classes()).toContain('animate-spin')

    answer(json(200, apiSession()))
    await flushPromises()
  })

  it('explains that the session expired', async () => {
    mockApi({})
    const { session, wrapper } = await renderApp('/login')

    session.sessionExpired = true
    await flushPromises()

    expect(wrapper.get('[role="status"]').text()).toBe(
      'Tu sesión expiró. Inicia sesión nuevamente.',
    )
  })

  it('explains that another account was opened in another tab', async () => {
    mockApi({})
    const { session, wrapper } = await renderApp('/login')

    session.replacedByOtherAccount = true
    await flushPromises()

    expect(wrapper.get('[role="status"]').text()).toBe(
      'Se inició sesión con otra cuenta en otra pestaña.',
    )
  })

  it('confirms a new account when registration could not log in', async () => {
    mockApi({})
    const { wrapper } = await renderApp('/login?registered=1')

    expect(wrapper.get('[role="status"]').text()).toBe(
      'Tu cuenta fue creada. Inicia sesión para continuar.',
    )
  })

  it('marks each field and the button with an icon, hidden from screen readers', async () => {
    mockApi({})
    const { wrapper } = await renderApp('/login')
    const iconOf = (id: string) => wrapper.get(`#${id}`).element.parentElement!.querySelector('svg')

    expect(iconOf('login-email')?.dataset.icon).toBe('mail')
    expect(iconOf('login-password')?.dataset.icon).toBe('lock')
    expect(wrapper.get('#login-email').classes()).toContain('pl-11')
    const button = wrapper.get('button[type="submit"]')
    expect(button.text()).toBe('Ingresar')
    expect(button.get('svg').attributes('aria-hidden')).toBe('true')
    expect(button.get('svg').classes()).not.toContain('animate-spin')
  })

  it('keeps each label inside its field, right after the input, so it can move up', async () => {
    mockApi({})
    const { wrapper } = await renderApp('/login')

    for (const [id, text] of [
      ['login-email', 'Email'],
      ['login-password', 'Contraseña'],
    ]) {
      const input = wrapper.get(`#${id}`)
      // An empty placeholder tells the label whether the field is empty.
      expect(input.attributes('placeholder')).toBe(' ')
      const label = input.element.nextElementSibling
      expect(label?.tagName).toBe('LABEL')
      expect(label?.getAttribute('for')).toBe(id)
      expect(label?.textContent?.trim()).toBe(text)
    }
  })

  it('lets the user see the password while typing it', async () => {
    mockApi({})
    const { wrapper } = await renderApp('/login')
    const toggle = wrapper.get('button[aria-label="Mostrar contraseña"]')

    await toggle.trigger('click')

    expect(wrapper.get('#login-password').attributes('type')).toBe('text')
    // The name stays; the pressed state tells whether it is shown.
    expect(toggle.attributes()).toMatchObject({
      'aria-label': 'Mostrar contraseña',
      'aria-pressed': 'true',
    })

    await toggle.trigger('click')
    expect(wrapper.get('#login-password').attributes('type')).toBe('password')
    expect(toggle.attributes('aria-pressed')).toBe('false')
  })

  it('links to the registration page', async () => {
    mockApi({})
    const { wrapper, waitForRoute } = await renderApp('/login')

    await wrapper.get('a[href="/registro"]').trigger('click')

    await waitForRoute('/registro')
    expect(wrapper.get('h1').text()).toBe('Crear cuenta')
  })
})
