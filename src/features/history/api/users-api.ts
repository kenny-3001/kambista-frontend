import type { UserDto } from '@/features/auth/session-user'
import { http } from '@/shared/api/http'
import type { HttpClient } from '@/shared/api/http-client'

/** Most users the picker asks for; the API accepts up to 50. */
export const USER_SEARCH_LIMIT = 8

export function createUsersApi(client: HttpClient) {
  return {
    /** GET /users (admins only): users whose name or email contains `search`. */
    async searchUsers(search: string, signal?: AbortSignal): Promise<UserDto[]> {
      const { data } = await client.get<UserDto[]>('/users', {
        query: { search: search.trim(), limit: USER_SEARCH_LIMIT },
        signal,
      })
      return data
    },
  }
}

export type UsersApi = ReturnType<typeof createUsersApi>

export const usersApi = createUsersApi(http)
