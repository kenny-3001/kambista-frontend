export const REFRESH_LOCK = 'kambista.session-refresh'

/**
 * Runs the renewal while holding a lock shared by every tab of the app.
 * Refresh tokens work once: if two tabs renewed with the same token at the
 * same time, the server would see a reuse and close the session. Browsers
 * without the Web Locks API simply run the task.
 */
export function withRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks
  return locks ? locks.request(REFRESH_LOCK, task) : task()
}
