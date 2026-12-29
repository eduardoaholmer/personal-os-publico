import { readConfig } from '../_shared/config.ts'
import { createGoogleClient } from '../_shared/google.ts'
import { createCalendarHandler } from '../_shared/handlers/calendar.ts'
import { createRestStore } from '../_shared/store.ts'

const config = readConfig((name) => Deno.env.get(name))

Deno.serve(
  createCalendarHandler({
    config,
    google: createGoogleClient(fetch, config.googleClientId, config.googleClientSecret),
    store: createRestStore(fetch, config),
    now: () => Date.now(),
  }),
)
