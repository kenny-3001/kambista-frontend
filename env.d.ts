/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the Kambista API, including the version prefix. */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
