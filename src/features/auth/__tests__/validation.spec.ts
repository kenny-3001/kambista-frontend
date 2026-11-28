import { describe, expect, it } from 'vitest'

import {
  AUTH_MESSAGES,
  loginPassword,
  passwordRequirements,
  validateLogin,
  validateRegister,
} from '../validation'

describe('validateLogin', () => {
  it('accepts a complete form', () => {
    expect(validateLogin({ email: ' juan@example.com ', password: 'x' })).toEqual({})
  })

  it('takes a password of only spaces as empty', () => {
    expect(validateLogin({ email: 'juan@example.com', password: '   ' }).password).toBe(
      AUTH_MESSAGES.passwordRequired,
    )
  })

  it('drops the spaces around the password on login, and nothing else', () => {
    expect(loginPassword('  MiClave2024 ')).toBe('MiClave2024')
    expect(loginPassword('MiClave2024')).toBe('MiClave2024')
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
  const valid = {
    nombre: 'Juan Pérez',
    email: 'juan@example.com',
    password: 'MiClave2024',
    confirmacion: 'MiClave2024',
  }
  /** A valid form with this password, typed the same twice. */
  const withPassword = (password: string) => ({ ...valid, password, confirmacion: password })

  it('accepts a complete form', () => {
    expect(validateRegister(valid)).toEqual({})
  })

  it('requires every field', () => {
    expect(validateRegister({ nombre: ' ', email: '', password: '', confirmacion: '' })).toEqual({
      nombre: AUTH_MESSAGES.nameRequired,
      email: AUTH_MESSAGES.emailRequired,
      password: AUTH_MESSAGES.passwordRequired,
      confirmacion: AUTH_MESSAGES.confirmationRequired,
    })
  })

  it('limits the name to 100 characters, ignoring surrounding spaces', () => {
    expect(validateRegister({ ...valid, nombre: ` ${'a'.repeat(100)} ` })).toEqual({})
    expect(validateRegister({ ...valid, nombre: 'a'.repeat(101) }).nombre).toBe(
      AUTH_MESSAGES.nameTooLong,
    )
  })

  it.each([
    ['fewer than 8 characters', 'abc1234', AUTH_MESSAGES.passwordTooShort],
    ['no letter', '12345678', AUTH_MESSAGES.passwordNoLetter],
    ['no number', 'contraseña', AUTH_MESSAGES.passwordNoDigit],
    ['a space', 'mi clave 2024', AUTH_MESSAGES.passwordHasSpaces],
    ['a space at the end', 'MiClave2024 ', AUTH_MESSAGES.passwordHasSpaces],
  ])('rejects a password with %s, as the server does', (_label, password, message) => {
    expect(validateRegister(withPassword(password)).password).toBe(message)
  })

  it('accepts the example password of the statement, with ñ as a letter', () => {
    expect(validateRegister(withPassword('contraseña123'))).toEqual({})
    expect(validateRegister(withPassword('ñññññññ1'))).toEqual({})
  })

  it('counts the password limit in bytes, as the server does', () => {
    expect(validateRegister(withPassword('a'.repeat(71) + '1'))).toEqual({})
    // 41 characters, but ñ takes 2 bytes: 81 bytes.
    expect(validateRegister(withPassword('ñ'.repeat(40) + '1')).password).toBe(
      AUTH_MESSAGES.passwordTooLong,
    )
  })

  it('asks to type the password twice, the same', () => {
    expect(validateRegister({ ...valid, confirmacion: '' }).confirmacion).toBe(
      AUTH_MESSAGES.confirmationRequired,
    )
    expect(validateRegister({ ...valid, confirmacion: 'MiClave2025' }).confirmacion).toBe(
      AUTH_MESSAGES.confirmationMismatch,
    )
  })
})

describe('passwordRequirements', () => {
  const met = (password: string) =>
    passwordRequirements(password)
      .filter((rule) => rule.met)
      .map((rule) => rule.id)

  it('ticks each rule as it is met', () => {
    expect(met('')).toEqual([])
    expect(met('abc')).toEqual(['letter', 'spaces'])
    expect(met('abc1')).toEqual(['letter', 'digit', 'spaces'])
    expect(met('abcdefg1')).toEqual(['length', 'letter', 'digit', 'spaces'])
    expect(met('12345678')).toEqual(['length', 'digit', 'spaces'])
    expect(met('mi clave 2024')).toEqual(['length', 'letter', 'digit'])
  })
})
