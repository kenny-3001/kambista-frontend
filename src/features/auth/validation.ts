import type { FieldErrors } from '@/shared/forms/use-form'

// Same rules and messages as the API, so the user sees one consistent
// wording whether the browser or the server catches the problem.
export const NAME_MAX_LENGTH = 100
export const PASSWORD_MIN_LENGTH = 8
/** bcrypt only uses 72 bytes: letters with accents and ñ take 2. */
export const PASSWORD_MAX_BYTES = 72
/** Any letter, accented ones and ñ included. */
const PASSWORD_LETTER = /\p{L}/u
const PASSWORD_DIGIT = /[0-9]/
const PASSWORD_SPACE = /\s/

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const AUTH_MESSAGES = {
  nameRequired: 'El nombre es obligatorio',
  nameTooLong: `El nombre no puede superar los ${NAME_MAX_LENGTH} caracteres`,
  emailRequired: 'El email es obligatorio',
  emailInvalid: 'El email no tiene un formato válido',
  passwordRequired: 'La contraseña es obligatoria',
  passwordTooShort: `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`,
  passwordNoLetter: 'La contraseña debe tener al menos una letra',
  passwordNoDigit: 'La contraseña debe tener al menos un número',
  passwordHasSpaces: 'La contraseña no puede tener espacios',
  confirmationRequired: 'Confirma tu contraseña',
  confirmationMismatch: 'Las contraseñas no coinciden',
  passwordTooLong: `La contraseña es demasiado larga: máximo ${PASSWORD_MAX_BYTES} caracteres (las letras con tilde y la ñ cuentan como 2)`,
} as const

export interface LoginForm {
  email: string
  password: string
}

export interface RegisterForm {
  nombre: string
  email: string
  password: string
  /** Typed twice to catch a typo; never sent to the API. */
  confirmacion: string
}

/** What a new password needs, in the order the form lists it. */
export function passwordRequirements(password: string) {
  return [
    {
      id: 'length',
      label: `Al menos ${PASSWORD_MIN_LENGTH} caracteres`,
      met: password.length >= PASSWORD_MIN_LENGTH,
    },
    { id: 'letter', label: 'Al menos una letra', met: PASSWORD_LETTER.test(password) },
    { id: 'digit', label: 'Al menos un número', met: PASSWORD_DIGIT.test(password) },
    // Not ticked on an empty field: nothing has been typed to check yet.
    { id: 'spaces', label: 'Sin espacios', met: password !== '' && !PASSWORD_SPACE.test(password) },
  ]
}

function newPasswordError(password: string): string | undefined {
  if (password === '') return AUTH_MESSAGES.passwordRequired
  if (password.length < PASSWORD_MIN_LENGTH) return AUTH_MESSAGES.passwordTooShort
  if (!PASSWORD_LETTER.test(password)) return AUTH_MESSAGES.passwordNoLetter
  if (!PASSWORD_DIGIT.test(password)) return AUTH_MESSAGES.passwordNoDigit
  if (PASSWORD_SPACE.test(password)) return AUTH_MESSAGES.passwordHasSpaces
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    return AUTH_MESSAGES.passwordTooLong
  }
  return undefined
}

/**
 * The password as sent on login, without spaces around it. The field already
 * drops spaces as they are typed or pasted; this also covers a value set in
 * another way, such as the browser's autofill. New passwords cannot contain
 * spaces, so a valid password is never changed.
 */
export function loginPassword(password: string): string {
  return password.trim()
}

function emailError(email: string): string | undefined {
  const value = email.trim()
  if (!value) return AUTH_MESSAGES.emailRequired
  if (!EMAIL_FORMAT.test(value)) return AUTH_MESSAGES.emailInvalid
  return undefined
}

function withoutEmpty<F>(errors: Record<keyof F, string | undefined>): FieldErrors<F> {
  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message !== undefined),
  ) as FieldErrors<F>
}

export function validateLogin(form: LoginForm): FieldErrors<LoginForm> {
  return withoutEmpty<LoginForm>({
    email: emailError(form.email),
    // Spaces around the password are dropped on login (see loginPassword).
    password: loginPassword(form.password) === '' ? AUTH_MESSAGES.passwordRequired : undefined,
  })
}

export function validateRegister(form: RegisterForm): FieldErrors<RegisterForm> {
  const name = form.nombre.trim()
  return withoutEmpty<RegisterForm>({
    nombre: !name
      ? AUTH_MESSAGES.nameRequired
      : name.length > NAME_MAX_LENGTH
        ? AUTH_MESSAGES.nameTooLong
        : undefined,
    email: emailError(form.email),
    password: newPasswordError(form.password),
    confirmacion:
      form.confirmacion === ''
        ? AUTH_MESSAGES.confirmationRequired
        : form.confirmacion !== form.password
          ? AUTH_MESSAGES.confirmationMismatch
          : undefined,
  })
}
