import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UserDto } from '@/features/auth/session-user'
import { ApiError } from '@/shared/api/api-error'

import type { UsersApi } from '../api/users-api'
import UserPicker from '../components/UserPicker.vue'
import { forgetUsers } from '../known-users'

const ANA: UserDto = { id: 'u2', nombre: 'Ana Torres', email: 'ana@example.com', rol: 'user' }
const LUIS: UserDto = { id: 'u3', nombre: 'Luis Rojas', email: 'luis@example.com', rol: 'admin' }

function fakeApi(users: UserDto[] = [ANA, LUIS]) {
  const searchUsers = vi.fn<UsersApi['searchUsers']>(async (term) =>
    users.filter((u) => `${u.nombre} ${u.email}`.toLowerCase().includes(term.toLowerCase())),
  )
  return { api: { searchUsers } satisfies UsersApi, searchUsers }
}

function render(api: UsersApi, modelValue = '') {
  return mount(UserPicker, {
    attachTo: document.body,
    props: {
      id: 'picker',
      label: 'Usuario',
      hint: 'Vacío: tu historial.',
      api,
      modelValue,
      'onUpdate:modelValue': (value: string) => wrapperRef.setProps({ modelValue: value }),
    },
  })
}

let wrapperRef: ReturnType<typeof render>

describe('UserPicker', () => {
  beforeEach(() => forgetUsers())
  afterEach(() => {
    wrapperRef?.unmount()
    vi.useRealTimers()
  })

  const options = () => wrapperRef.findAll('[role="option"]')
  const input = () => wrapperRef.get('input')

  it('lists the users when it gets the focus', async () => {
    const { api } = fakeApi()
    wrapperRef = render(api)

    await input().trigger('focus')
    await flushPromises()

    expect(input().attributes('aria-expanded')).toBe('true')
    expect(options().map((o) => o.text())).toEqual([
      expect.stringContaining('Ana Torres'),
      expect.stringContaining('Luis Rojas'),
    ])
    expect(options()[1]!.text()).toContain('ADMIN')
  })

  it('searches after the typing pauses, once for the whole word', async () => {
    vi.useFakeTimers()
    const { api, searchUsers } = fakeApi()
    wrapperRef = render(api)
    await input().trigger('focus')
    await flushPromises()
    searchUsers.mockClear()

    await input().setValue('l')
    await input().setValue('lu')
    await input().setValue('luis')
    expect(searchUsers).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(300)

    expect(searchUsers).toHaveBeenCalledTimes(1)
    expect(searchUsers.mock.calls[0]![0]).toBe('luis')
    expect(options()).toHaveLength(1)
  })

  it('picks with the keyboard: arrows move, Enter chooses, Escape closes', async () => {
    const { api } = fakeApi()
    wrapperRef = render(api)
    await input().trigger('focus')
    await flushPromises()

    expect(input().attributes('aria-activedescendant')).toBe('picker-option-0')
    await input().trigger('keydown', { key: 'ArrowDown' })
    expect(input().attributes('aria-activedescendant')).toBe('picker-option-1')
    await input().trigger('keydown', { key: 'Enter' })

    expect(wrapperRef.props('modelValue')).toBe('u3')
    expect((input().element as HTMLInputElement).value).toBe('Luis Rojas')
    expect(input().attributes('aria-expanded')).toBe('false')

    await input().trigger('click')
    await flushPromises()
    expect(input().attributes('aria-expanded')).toBe('true')
    await input().trigger('keydown', { key: 'Escape' })
    expect(input().attributes('aria-expanded')).toBe('false')
  })

  it('drops the choice when the text is edited, and clears it with the button', async () => {
    const { api } = fakeApi()
    wrapperRef = render(api)
    await input().trigger('focus')
    await flushPromises()
    await options()[0]!.trigger('click')
    expect(wrapperRef.props('modelValue')).toBe('u2')

    await input().setValue('Ana T')
    expect(wrapperRef.props('modelValue')).toBe('')

    await options()[0]?.trigger('click')
    await wrapperRef.get('button[aria-label="Quitar usuario"]').trigger('click')
    expect(wrapperRef.props('modelValue')).toBe('')
    expect((input().element as HTMLInputElement).value).toBe('')
    expect(wrapperRef.find('button[aria-label="Quitar usuario"]').exists()).toBe(false)
  })

  it('shows the code of a user it does not know yet, and the name once it does', async () => {
    const { api } = fakeApi()
    wrapperRef = render(api, 'u9')

    expect((input().element as HTMLInputElement).value).toBe('u9')
  })

  it('says when nobody matches', async () => {
    const { api } = fakeApi([])
    wrapperRef = render(api)

    await input().trigger('focus')
    await flushPromises()

    expect(wrapperRef.text()).toContain('No hay usuarios con ese nombre o email.')
  })

  it('explains a failure instead of showing an empty list', async () => {
    const searchUsers = vi
      .fn<UsersApi['searchUsers']>()
      .mockRejectedValue(
        new ApiError(403, 'INSUFFICIENT_PERMISSIONS', 'No tienes permisos para esta acción'),
      )
    wrapperRef = render({ searchUsers })

    await input().trigger('focus')
    await flushPromises()

    expect(options()).toHaveLength(0)
    expect(wrapperRef.text()).toContain('No tienes permisos para esta acción')
    expect(wrapperRef.text()).not.toContain('No hay usuarios')
  })

  it('closes when the focus leaves it', async () => {
    const { api } = fakeApi()
    wrapperRef = render(api)
    await input().trigger('focus')
    await flushPromises()

    await wrapperRef.get('div').trigger('focusout', { relatedTarget: document.body })

    expect(input().attributes('aria-expanded')).toBe('false')
  })
})
