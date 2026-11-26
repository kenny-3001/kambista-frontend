import { nextTick } from 'vue'
import type { Router } from 'vue-router'

/** Moves the focus to the start of the page's content: its main heading. */
export function focusPageHeading(): void {
  const heading = document.querySelector<HTMLElement>('main h1')
  if (!heading) return
  // Headings are not focusable; -1 lets script focus them, not the Tab key.
  heading.tabIndex = -1
  heading.focus()
}

/**
 * In a single-page app the browser does not announce a new page: the focus
 * stays on the link that was clicked. After moving to another page, the
 * focus goes to its heading, so screen readers read where the user landed.
 *
 * The first load is left alone (the browser already starts at the top), and
 * so are changes that keep the page, such as history filters or pagination.
 */
export function focusPageOnNavigation(router: Router): void {
  router.afterEach(async (to, from, failure) => {
    if (failure || from.matched.length === 0 || to.path === from.path) return
    await nextTick()
    focusPageHeading()
  })
}
