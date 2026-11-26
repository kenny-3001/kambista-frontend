import type { HttpClient } from '@/shared/api/http-client'

import type { SessionStore } from './stores/session'

/** Lets the HTTP client authenticate requests and renew the session. */
export function connectSession(client: HttpClient, session: SessionStore): void {
  client.useAuth({
    getAccessToken: () => session.accessToken,
    refresh: () => session.refresh(),
    onSessionExpired: () => session.expire(),
  })
}
