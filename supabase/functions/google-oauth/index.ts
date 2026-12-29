import { readConfig } from '../_shared/config.ts'
import { createGoogleClient } from '../_shared/google.ts'
import { createOAuthHandler } from '../_shared/handlers/oauth.ts'
import { createRestStore } from '../_shared/store.ts'

const config = readConfig((name) => Deno.env.get(name))

Deno.serve(
  createOAuthHandler({
    config,
    google: createGoogleClient(fetch, config.googleClientId, config.googleClientSecret),
    store: createRestStore(fetch, config),
    now: () => Date.now(),
    nonce: () => crypto.randomUUID(),
  }),
)
