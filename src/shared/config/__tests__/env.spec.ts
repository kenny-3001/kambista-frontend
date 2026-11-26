import { describe, expect, it } from 'vitest'

import { readConfig } from '../env'

const env = (values: Record<string, string>) => values as ImportMetaEnv

describe('readConfig', () => {
  it('uses the API URL from the environment', () => {
    expect(readConfig(env({ VITE_API_URL: 'https://api.example.com/v1' }))).toEqual({
      apiUrl: 'https://api.example.com/v1',
    })
  })

  it('falls back to the local backend when the variable is missing or blank', () => {
    const expected = { apiUrl: 'http://localhost:3000/v1' }

    expect(readConfig(env({}))).toEqual(expected)
    expect(readConfig(env({ VITE_API_URL: '   ' }))).toEqual(expected)
  })

  it('removes trailing slashes so paths can be appended safely', () => {
    expect(readConfig(env({ VITE_API_URL: 'http://localhost:3000/v1//' })).apiUrl).toBe(
      'http://localhost:3000/v1',
    )
  })

  it.each(['localhost:3000', 'not a url', 'ftp://example.com/v1'])(
    'rejects the invalid URL "%s" with a clear message',
    (value) => {
      expect(() => readConfig(env({ VITE_API_URL: value }))).toThrow(/VITE_API_URL/)
    },
  )
})
