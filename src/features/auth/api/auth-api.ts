import { http } from '@/shared/api/http'
import type { HttpClient } from '@/shared/api/http-client'

import type { UserDto } from '../session-user'

/** Answer of login and refresh. */
export interface SessionDto {
  access_token: string
  refresh_token: string
  usuario: UserDto
}

export interface RegisterInput {
  nombre: string
  email: string
  password: string
}

// None of these carry the access token: they are how a session starts,
// continues or ends.
export function createAuthApi(client: HttpClient) {
  return {
    async login(email: string, password: string): Promise<SessionDto> {
      const { data } = await client.post<SessionDto>('/auth/login', {
        body: { email, password },
        auth: false,
      })
      return data
    },

    async register(input: RegisterInput): Promise<UserDto> {
      const { data } = await client.post<{ usuario: UserDto }>('/auth/register', {
        body: input,
        auth: false,
      })
      return data.usuario
    },

    async refresh(refreshToken: string): Promise<SessionDto> {
      const { data } = await client.post<SessionDto>('/auth/refresh', {
        body: { refresh_token: refreshToken },
        auth: false,
      })
      return data
    },

    async logout(refreshToken: string): Promise<void> {
      await client.post<void>('/auth/logout', {
        body: { refresh_token: refreshToken },
        auth: false,
      })
    },
  }
}

export const authApi = createAuthApi(http)
