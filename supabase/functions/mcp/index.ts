import { readMcpConfig } from '../_shared/config.ts'
import { createMcpHandler } from '../_shared/handlers/mcp.ts'

const config = readMcpConfig((name) => Deno.env.get(name))

Deno.serve(createMcpHandler({ config, fetch, now: () => Date.now() }))
