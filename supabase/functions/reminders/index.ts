import { readServerConfig } from '../_shared/config.ts'
import { createRemindersHandler } from '../_shared/handlers/reminders.ts'
import { createReminderStore } from '../_shared/reminder-store.ts'
import { userFromJwt } from '../_shared/store.ts'
import { createPusher } from '../_shared/webpush.ts'

const config = readServerConfig((name) => Deno.env.get(name))
const now = () => Date.now()
// O serviço de push pede um contato do remetente: o endereço do app serve e não expõe e-mail.
const contact = config.appUrls.find((url) => url.startsWith('https://')) ?? 'https://localhost'

Deno.serve(
  createRemindersHandler({
    config,
    store: createReminderStore(fetch, config),
    userFromJwt: userFromJwt(fetch, config),
    push: createPusher(fetch, contact, now),
    now,
  }),
)
