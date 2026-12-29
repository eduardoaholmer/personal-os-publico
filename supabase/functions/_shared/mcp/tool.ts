import { type Context } from './context.ts'
import { type Args, type Fields, readArgs, schemaOf } from './fields.ts'

export type Tool = {
  name: string
  /** Como aparece no MCP: nome, descrição, campos e o que ela pode fazer. */
  listed: Record<string, unknown>
  call(raw: unknown, ctx: Context): Promise<unknown>
}

type Spec<F extends Fields> = {
  name: string
  title: string
  description: string
  fields: F
  /** read: só consulta; add: só acrescenta; change: troca o que já existe. */
  kind: 'read' | 'add' | 'change'
  run(args: Args<F>, ctx: Context): Promise<unknown>
}

export function tool<F extends Fields>({ name, title, description, fields, kind, run }: Spec<F>): Tool {
  return {
    name,
    listed: {
      name,
      title,
      description,
      inputSchema: schemaOf(fields),
      annotations: {
        title,
        readOnlyHint: kind === 'read',
        ...(kind === 'read' ? {} : { destructiveHint: kind === 'change' }),
        openWorldHint: false,
      },
    },
    call: async (raw, ctx) => run(readArgs(fields, raw), ctx),
  }
}
