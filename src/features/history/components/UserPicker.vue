<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

import type { UserDto } from '@/features/auth/session-user'
import { toFormAlert } from '@/shared/ui/alert'

import { usersApi, type UsersApi } from '../api/users-api'
import { knownUser, rememberUser } from '../known-users'

/** Wait this long after the last key before asking the API. */
const SEARCH_DELAY_MS = 250

/** The id of the chosen user; '' means "my own history". */
const model = defineModel<string>({ required: true })

const props = withDefaults(
  defineProps<{
    id: string
    label: string
    hint?: string
    error?: string
    api?: UsersApi
  }>(),
  { hint: undefined, error: undefined, api: () => usersApi },
)

const text = ref('')
const open = ref(false)
const options = ref<UserDto[]>([])
const activeIndex = ref(-1)
const loading = ref(false)
const problem = ref<string | null>(null)
/** Whether a search has answered at least once since the list was opened. */
const loaded = ref(false)
/** The id this component last set itself, to tell outside changes apart. */
let ownId = ''

const root = ref<HTMLElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const listboxId = computed(() => `${props.id}-listbox`)
const hintId = computed(() => `${props.id}-hint`)
const errorId = computed(() => `${props.id}-error`)
const describedBy = computed(() =>
  props.error ? errorId.value : props.hint ? hintId.value : undefined,
)
const optionId = (index: number) => `${props.id}-option-${index}`

/** What the field says for a chosen id: the name when known, else the code. */
function labelFor(id: string): string {
  return knownUser(id)?.nombre ?? id
}

// The field follows the chosen id when it changes from outside (URL, back).
watch(
  model,
  (id) => {
    if (id !== ownId) text.value = id ? labelFor(id) : ''
    ownId = id
  },
  { immediate: true },
)

let timer: ReturnType<typeof setTimeout> | undefined
let controller: AbortController | undefined

async function search(term: string): Promise<void> {
  controller?.abort()
  const own = new AbortController()
  controller = own
  loading.value = true
  problem.value = null
  try {
    const users = await props.api.searchUsers(term, own.signal)
    if (controller !== own) return
    options.value = users
    activeIndex.value = users.length > 0 ? 0 : -1
    loaded.value = true
  } catch (error) {
    if (own.signal.aborted || controller !== own) return
    options.value = []
    activeIndex.value = -1
    problem.value = toFormAlert(error).message
    loaded.value = true
  } finally {
    if (controller === own) loading.value = false
  }
}

function openList(): void {
  if (open.value) return
  open.value = true
  // Right after choosing someone the field holds their name, which would
  // narrow the list to that one person: show everyone instead.
  void search(model.value ? '' : text.value)
}

function closeList(): void {
  open.value = false
  activeIndex.value = -1
  clearTimeout(timer)
  controller?.abort()
  loading.value = false
}

function onInput(): void {
  // Typing over a choice drops it: the text no longer names that person.
  if (model.value) {
    ownId = ''
    model.value = ''
  }
  open.value = true
  clearTimeout(timer)
  loading.value = true
  timer = setTimeout(() => void search(text.value), SEARCH_DELAY_MS)
}

function choose(user: UserDto): void {
  rememberUser(user)
  ownId = user.id
  text.value = user.nombre
  model.value = user.id
  closeList()
}

function clear(): void {
  text.value = ''
  ownId = ''
  model.value = ''
  closeList()
  input.value?.focus()
}

function move(step: 1 | -1): void {
  if (!open.value) {
    openList()
    return
  }
  const count = options.value.length
  if (count === 0) return
  activeIndex.value = (activeIndex.value + step + count) % count
  void nextTick(() =>
    document.getElementById(optionId(activeIndex.value))?.scrollIntoView?.({ block: 'nearest' }),
  )
}

function onKeydown(event: KeyboardEvent): void {
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      move(1)
      break
    case 'ArrowUp':
      event.preventDefault()
      move(-1)
      break
    case 'Enter': {
      // With the list open, Enter picks instead of sending the form.
      const user = options.value[activeIndex.value]
      if (open.value && user) {
        event.preventDefault()
        choose(user)
      }
      break
    }
    case 'Escape':
      if (open.value) {
        event.preventDefault()
        closeList()
      }
      break
    case 'Tab':
      closeList()
      break
  }
}

function onFocusOut(event: FocusEvent): void {
  const next = event.relatedTarget
  if (next instanceof Node && root.value?.contains(next)) return
  closeList()
}

const initial = (user: UserDto) => (user.nombre.trim()[0] ?? '?').toUpperCase()

const announcement = computed(() => {
  if (!open.value || loading.value) return ''
  if (problem.value) return problem.value
  const count = options.value.length
  return count === 0
    ? 'No hay usuarios con ese nombre o email'
    : `${count} ${count === 1 ? 'usuario' : 'usuarios'} disponibles`
})

onBeforeUnmount(() => {
  clearTimeout(timer)
  controller?.abort()
})
</script>

<template>
  <div ref="root" class="relative flex flex-col gap-1.5" @focusout="onFocusOut">
    <label :for="id" class="text-sm font-medium">{{ label }}</label>
    <div class="relative">
      <svg
        class="pointer-events-none absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-muted"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </svg>
      <input
        :id="id"
        ref="input"
        v-model="text"
        type="text"
        role="combobox"
        autocomplete="off"
        placeholder="Buscar por nombre o email"
        aria-autocomplete="list"
        :aria-expanded="open"
        :aria-controls="listboxId"
        :aria-activedescendant="open && activeIndex >= 0 ? optionId(activeIndex) : undefined"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="describedBy"
        :class="[
          'h-11 w-full rounded-lg pr-11 pl-10 text-[15px] text-ink placeholder:text-muted border-b-2 bg-canvas transition-[background-color,border-color] duration-200 dark:bg-surface-muted',
          error
            ? 'border-danger focus:bg-brand-soft/60 focus-visible:outline-none dark:focus:bg-brand-soft/60'
            : 'border-transparent hover:not-focus:bg-line/60 focus:border-brand focus:bg-brand-soft/60 focus-visible:outline-none dark:hover:not-focus:bg-line dark:focus:bg-brand-soft/60',
        ]"
        @focus="openList"
        @click="openList"
        @input="onInput"
        @keydown="onKeydown"
      />
      <button
        v-if="text"
        type="button"
        class="absolute inset-y-0 right-0 flex w-11 animate-fade items-center justify-center rounded-r-lg text-muted hover:text-ink"
        aria-label="Quitar usuario"
        @click="clear"
      >
        <svg
          class="size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>

    <Transition name="listbox">
      <div
        v-if="open"
        class="card absolute top-full right-0 left-0 z-30 mt-1.5 max-h-72 origin-top overflow-y-auto p-1.5 shadow-(--elevation-lift)"
      >
        <ul :id="listboxId" role="listbox" :aria-label="label" class="flex flex-col gap-0.5">
          <li
            v-for="(user, index) in options"
            :id="optionId(index)"
            :key="user.id"
            role="option"
            :aria-selected="user.id === model"
            class="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 aria-selected:bg-brand-soft"
            :class="index === activeIndex && 'bg-brand-soft'"
            @mousedown.prevent
            @mousemove="activeIndex = index"
            @click="choose(user)"
          >
            <span
              class="flex size-8 flex-none items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand-ink"
              aria-hidden="true"
            >
              {{ initial(user) }}
            </span>
            <span class="flex min-w-0 flex-1 flex-col leading-tight">
              <span class="truncate text-sm font-semibold">{{ user.nombre }}</span>
              <span class="truncate text-xs text-muted">{{ user.email }}</span>
            </span>
            <span
              v-if="user.rol === 'admin'"
              class="rounded bg-brand-soft px-1.5 py-0.5 text-[11px] font-semibold text-brand-ink"
            >
              ADMIN
            </span>
          </li>
        </ul>

        <div
          v-if="loading && options.length === 0"
          class="flex flex-col gap-2 p-2"
          aria-hidden="true"
        >
          <div v-for="row in 3" :key="row" class="skeleton h-8 rounded-lg" />
        </div>
        <p v-else-if="problem" class="px-3 py-3 text-sm text-danger-ink">{{ problem }}</p>
        <p
          v-else-if="loaded && !loading && options.length === 0"
          class="px-3 py-4 text-center text-sm text-muted"
        >
          No hay usuarios con ese nombre o email.
        </p>
      </div>
    </Transition>

    <p class="sr-only" aria-live="polite">{{ announcement }}</p>
    <p v-if="error" :id="errorId" class="animate-slide-down text-[13px] text-danger">{{ error }}</p>
    <p v-else-if="hint" :id="hintId" class="text-[13px] text-muted">{{ hint }}</p>
  </div>
</template>

<style scoped>
.listbox-enter-active,
.listbox-leave-active {
  transition:
    opacity 160ms ease,
    transform 180ms var(--ease-out-soft);
}
.listbox-enter-from,
.listbox-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.98);
}
</style>
