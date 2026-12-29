/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** URL do projeto Supabase (local: http://127.0.0.1:54421). */
  readonly VITE_SUPABASE_URL?: string
  /** Chave pública (anon). Nunca a service role. */
  readonly VITE_SUPABASE_ANON_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
