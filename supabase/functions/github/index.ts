import { readServerConfig, functionsUrlOf } from '../_shared/config.ts'
import { createGitHubClient } from '../_shared/github/client.ts'
import { createReader } from '../_shared/github/reader.ts'
import { createGitHubStore } from '../_shared/github/store.ts'
import { createGitHubHandler } from '../_shared/handlers/github.ts'

declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void } | undefined

const env = (name: string) => Deno.env.get(name)
const server = readServerConfig(env)
const config = { ...server, functionsUrl: functionsUrlOf(env, server.supabaseUrl) }
const now = () => Date.now()
const github = createGitHubClient(fetch, now)
const store = createGitHubStore(fetch, config)
const reader = createReader({
  github,
  store,
  now,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
})

Deno.serve(
  createGitHubHandler({
    config,
    github,
    store,
    reader,
    now,
    uuid: () => crypto.randomUUID(),
    defer(work) {
      const safe = work.catch((error: unknown) =>
        console.error('github depois', error instanceof Error ? error.message : error),
      )
      if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(safe)
    },
  }),
)
