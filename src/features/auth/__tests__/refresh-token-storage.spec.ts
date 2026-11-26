import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { refreshTokenStorage } from '../refresh-token-storage'

describe('refreshTokenStorage', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('stores, reads and clears the token with the id of its user', () => {
    refreshTokenStorage.set('refresh-1', 'u1')
    expect(refreshTokenStorage.get()).toBe('refresh-1')
    expect(refreshTokenStorage.owner()).toBe('u1')

    refreshTokenStorage.clear()
    expect(refreshTokenStorage.get()).toBeNull()
    expect(refreshTokenStorage.owner()).toBeNull()
  })

  it('behaves as empty when the browser blocks storage', () => {
    const blocked = () => {
      throw new DOMException('Access denied', 'SecurityError')
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked)

    expect(() => refreshTokenStorage.set('refresh-1', 'u1')).not.toThrow()
    expect(refreshTokenStorage.get()).toBeNull()
    expect(refreshTokenStorage.owner()).toBeNull()
    expect(() => refreshTokenStorage.clear()).not.toThrow()
  })
})
