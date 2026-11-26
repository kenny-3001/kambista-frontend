import { computed, nextTick, reactive, ref, watch } from 'vue'

import type { ApiError } from '../api/api-error'

export type FieldErrors<F> = Partial<Record<keyof F, string>>

/** A form whose fields are all text, as typed by the user. */
export type TextFields<F> = { [K in keyof F]: string }

/**
 * Form state with the behaviour every form of the app shares: errors appear
 * on submit, then follow the user's typing; errors reported by the server
 * stay on their field until it is edited.
 *
 * Fields are deliberately not checked when the user leaves them: the message
 * appearing would move the submit button under the pointer between mouse
 * down and up, and the click would be lost.
 */
export function useForm<F extends TextFields<F>>(
  initial: F,
  validate: (values: F) => FieldErrors<F>,
) {
  const values = reactive({ ...initial }) as F
  const clientErrors = ref<FieldErrors<F>>({})
  const serverErrors = ref<FieldErrors<F>>({})
  const submitted = ref(false)

  const errors = computed<FieldErrors<F>>(() => ({
    ...clientErrors.value,
    ...serverErrors.value,
  }))

  watch(
    () => ({ ...values }),
    (now, before) => {
      const edited = (Object.keys(now) as (keyof F)[]).filter((key) => now[key] !== before[key])
      if (edited.length > 0) {
        const remaining = { ...serverErrors.value }
        edited.forEach((key) => delete remaining[key])
        serverErrors.value = remaining
      }
      if (submitted.value) {
        clientErrors.value = validate(values)
      }
    },
  )

  /** Validates every field; true when the form can be sent. */
  function validateAll(): boolean {
    submitted.value = true
    clientErrors.value = validate(values)
    return Object.keys(errors.value).length === 0
  }

  /**
   * Shows the server's field errors (VALIDATION_ERROR details) on the fields
   * of this form. Returns false when none of them belongs to this form.
   */
  function applyServerErrors(error: ApiError): boolean {
    const own = error.details.filter((detail) => detail.field in initial)
    serverErrors.value = Object.fromEntries(
      own.map((detail) => [detail.field, detail.message]),
    ) as FieldErrors<F>
    return own.length > 0
  }

  /** Shows a server error on one field (e.g. an email already registered). */
  function setServerError(field: keyof F, message: string): void {
    serverErrors.value = { ...serverErrors.value, [field]: message }
  }

  /** The first field with an error, in the order the form declares them. */
  const firstInvalidField = computed(() =>
    (Object.keys(initial) as (keyof F)[]).find((key) => errors.value[key]),
  )

  /**
   * Moves the focus to the first field with an error, so keyboard and screen
   * reader users land on it (and hear its message) right after submitting.
   */
  async function focusFirstInvalid(fieldIds: Record<keyof F, string>): Promise<void> {
    await nextTick()
    const field = firstInvalidField.value
    if (field !== undefined) {
      document.getElementById(fieldIds[field])?.focus()
    }
  }

  /** Back to a clean form (no errors shown), optionally keeping some values. */
  function reset(keep: Partial<F> = {}): void {
    Object.assign(values, { ...initial, ...keep })
    submitted.value = false
    clientErrors.value = {}
    serverErrors.value = {}
  }

  return {
    values,
    errors,
    validateAll,
    applyServerErrors,
    setServerError,
    firstInvalidField,
    focusFirstInvalid,
    reset,
  }
}
