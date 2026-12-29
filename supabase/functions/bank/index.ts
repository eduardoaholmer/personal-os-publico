import { readPluggyConfig, readServerConfig } from '../_shared/config.ts'
import { createBankHandler } from '../_shared/handlers/bank.ts'
import { createPluggyClient } from '../_shared/pluggy/client.ts'
import { userFromJwt } from '../_shared/store.ts'

const env = (name: string) => Deno.env.get(name)
const config = readServerConfig(env)
const pluggy = readPluggyConfig(env)

Deno.serve(
  createBankHandler({
    config,
    source: pluggy && {
      client: createPluggyClient(fetch, pluggy, () => Date.now()),
      itemIds: pluggy.itemIds,
      ownerId: pluggy.ownerId,
    },
    userFromJwt: userFromJwt(fetch, config),
  }),
)
