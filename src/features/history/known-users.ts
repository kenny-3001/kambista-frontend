import { reactive } from 'vue'

import type { UserDto } from '@/features/auth/session-user'

/**
 * Users the admin has already picked, by id. The URL only carries the id, so
 * this is how the page shows a name instead of a code while it is on screen.
 */
const known = reactive(new Map<string, UserDto>())

export function rememberUser(user: UserDto): void {
  known.set(user.id, user)
}

export function knownUser(id: string): UserDto | undefined {
  return known.get(id)
}

/** For tests. */
export function forgetUsers(): void {
  known.clear()
}
