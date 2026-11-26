import { describe, expect, it } from 'vitest'

import { AUTH_MESSAGES, validateLogin, validateRegister } from '../validation'

describe('validateLogin', () => {
  it('accepts a complete form', () => {
    expect(validateLogin({ email: ' juan@example.com ', password: 'x' })).toEqual({})
  })

  it('requires both fields', () => {
    expect(validateLogin({ email: '  ', password: '' })).toEqual({
      email: AUTH_MESSAGES.emailRequired,
      password: AUTH_MESSAGES.passwordRequired,
    })
  })

  it.each(['juan', 'juan@example', 'juan @example.com', '@example.com'])(
    'rejects the email "%s"',
    (email) => {
      expect(validateLogin({ email, password: 'x' }).email).toBe(AUTH_MESSAGES.emailInvalid)
    },
  )
})

describe('validateRegister', () => {
  const valid = { nombre: 'Juan Pérez', email: 'juan@example.com', password: 'MiClave2024' }

  it('accepts a complete form', () => {
    expect(validateRegister(valid)).toEqual({})
  })

  it('requires every field', () => {
    expect(validateRegister({ nombre: ' ', email: '', password: '' })).toEqual({
      nombre: AUTH_MESSAGES.nameRequired,
      email: AUTH_MESSAGES.emailRequired,
      password: AUTH_MESSAGES.passwordRequired,
    })
  })

  it('limits the name to 100 characters, ignoring surrounding spaces', () => {
    expect(validateRegister({ ...valid, nombre: ` ${'a'.repeat(100)} ` })).toEqual({})
    expect(validateRegister({ ...valid, nombre: 'a'.repeat(101) }).nombre).toBe(
      AUTH_MESSAGES.nameTooLong,
    )
  })

  it('asks for at least 8 characters in the password', () => {
    expect(validateRegister({ ...valid, password: '1234567' }).password).toBe(
      AUTH_MESSAGES.passwordTooShort,
    )
    expect(validateRegister({ ...valid, password: '12345678' })).toEqual({})
  })

  it('counts the password limit in bytes, as the server does', () => {
    expect(validateRegister({ ...valid, password: 'a'.repeat(72) })).toEqual({})
    // 40 characters, but ñ takes 2 bytes: 80 bytes.
    expect(validateRegister({ ...valid, password: 'ñ'.repeat(40) }).password).toBe(
      AUTH_MESSAGES.passwordTooLong,
    )
  })
})
