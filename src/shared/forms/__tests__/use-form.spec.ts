import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { ApiError } from '../../api/api-error'
import { useForm, type FieldErrors } from '../use-form'

interface Form {
  name: string
  email: string
}

const validate = (form: Form): FieldErrors<Form> => ({
  ...(form.name ? {} : { name: 'El nombre es obligatorio' }),
  ...(form.email.includes('@') ? {} : { email: 'El email no es válido' }),
})

const setup = () => useForm<Form>({ name: '', email: '' }, validate)

describe('useForm', () => {
  it('shows no errors until the form is submitted', async () => {
    const form = setup()
    form.values.email = 'x'
    await nextTick()

    expect(form.errors.value).toEqual({})
  })

  it('validates every field on submit and reports the first invalid one', () => {
    const form = setup()

    expect(form.validateAll()).toBe(false)
    expect(form.errors.value).toEqual({
      name: 'El nombre es obligatorio',
      email: 'El email no es válido',
    })
    expect(form.firstInvalidField.value).toBe('name')
  })

  it('follows the typing once submitted', async () => {
    const form = setup()
    form.validateAll()

    form.values.name = 'Juan'
    await nextTick()

    expect(form.errors.value).toEqual({ email: 'El email no es válido' })
  })

  it('keeps a server error on its field until that field is edited', async () => {
    const form = setup()
    form.values.name = 'Juan'
    form.values.email = 'juan@example.com'
    await nextTick()
    form.validateAll()
    form.setServerError('email', 'Ya existe un usuario registrado con este email')

    form.values.name = 'Juan Pérez'
    await nextTick()
    expect(form.errors.value.email).toBe('Ya existe un usuario registrado con este email')

    form.values.email = 'otro@example.com'
    await nextTick()
    expect(form.errors.value).toEqual({})
  })

  it('resets to a clean form, keeping the values asked for', async () => {
    const form = setup()
    form.values.name = 'Juan'
    form.validateAll()
    form.setServerError('name', 'Error del servidor')

    form.reset({ email: 'juan@example.com' })
    await nextTick()

    expect({ ...form.values }).toEqual({ name: '', email: 'juan@example.com' })
    expect(form.errors.value).toEqual({})
  })

  it('places the field errors of the server on its own fields only', () => {
    const form = setup()
    const error = new ApiError(400, 'VALIDATION_ERROR', 'Datos inválidos', [
      { field: 'email', message: 'El email no tiene un formato válido' },
      { field: 'other', message: 'No pertenece a este formulario' },
    ])

    expect(form.applyServerErrors(error)).toBe(true)
    expect(form.errors.value).toEqual({ email: 'El email no tiene un formato válido' })
    expect(form.applyServerErrors(new ApiError(400, 'VALIDATION_ERROR', 'x', []))).toBe(false)
  })
})
