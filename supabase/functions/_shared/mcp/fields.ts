/** Uma recusa com motivo: o texto volta para o Claude, que explica ou tenta de outro jeito. */
export class Refusal extends Error {}

/** Um campo de uma ferramenta: o que o Claude lê sobre ele e a conferência do que chega. */
export type Field<T, Required extends boolean = false> = {
  json: Record<string, unknown>
  required: Required
  read(value: unknown): T
}
export type Fields = Record<string, Field<unknown, boolean>>
export type Args<F extends Fields> = {
  [K in keyof F]: F[K] extends Field<infer T, infer R> ? (R extends true ? T : T | undefined) : never
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isId = (value: string) => UUID.test(value)

const optional = <T>(json: Record<string, unknown>, read: (value: unknown) => T): Field<T> => ({
  json,
  required: false,
  read,
})

function string(value: unknown): string {
  if (typeof value !== 'string') throw new Refusal('precisa ser um texto')
  return value.trim()
}

/** Texto. Vazio conta como erro: apagar não é com o conector. */
export const text = (description: string, max: number) =>
  optional({ type: 'string', description, minLength: 1, maxLength: max }, (value) => {
    const clean = string(value)
    if (!clean) throw new Refusal('não pode ficar vazio')
    if (clean.length > max) throw new Refusal(`aceita até ${max} letras`)
    return clean
  })

export const id = (description: string) =>
  optional({ type: 'string', format: 'uuid', description }, (value) => {
    const clean = string(value)
    if (!isId(clean)) throw new Refusal('precisa ser o id que veio de outra consulta')
    return clean.toLowerCase()
  })

export const day = (description: string) =>
  optional({ type: 'string', format: 'date', description: `${description} (AAAA-MM-DD)` }, (value) => {
    const clean = string(value)
    const real =
      /^\d{4}-\d{2}-\d{2}$/.test(clean) &&
      !Number.isNaN(Date.parse(clean)) &&
      Number(clean.slice(0, 4)) >= 1970
    // 31 de fevereiro vira março: compara de volta.
    if (!real || new Date(clean).toISOString().slice(0, 10) !== clean)
      throw new Refusal('precisa ser um dia que existe, como 2027-01-31')
    return clean
  })

export const hour = (description: string) =>
  optional(
    { type: 'string', pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$', description: `${description} (HH:MM)` },
    (value) => {
      const clean = string(value)
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(clean)) throw new Refusal('precisa ser uma hora, como 14:30')
      return clean
    },
  )

export const choice = <const O extends readonly string[]>(description: string, options: O) =>
  optional({ type: 'string', enum: options, description }, (value): O[number] => {
    const clean = string(value)
    if (!options.includes(clean)) throw new Refusal(`aceita: ${options.join(', ')}`)
    return clean
  })

export const integer = (description: string, min: number, max: number) =>
  optional({ type: 'integer', minimum: min, maximum: max, description }, (value) => {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max)
      throw new Refusal(`precisa ser um número inteiro de ${min} a ${max}`)
    return value
  })

export const flag = (description: string) =>
  optional({ type: 'boolean', description }, (value) => {
    if (typeof value !== 'boolean') throw new Refusal('precisa ser verdadeiro ou falso')
    return value
  })

export const list = (description: string, most: number, max: number) => {
  const item = text(description, max)
  return optional(
    {
      type: 'array',
      items: { type: 'string', minLength: 1, maxLength: max },
      minItems: 1,
      maxItems: most,
      description,
    },
    (value) => {
      if (!Array.isArray(value) || !value.length || value.length > most)
        throw new Refusal(`precisa ser uma lista de 1 a ${most} itens`)
      return value.map((one) => item.read(one))
    },
  )
}

export const must = <T>(field: Field<T>): Field<T, true> => ({ ...field, required: true })

export function schemaOf(fields: Fields) {
  const required = Object.keys(fields).filter((name) => fields[name]?.required)
  return {
    type: 'object',
    properties: Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.json])),
    ...(required.length ? { required } : {}),
    additionalProperties: false,
  }
}

export function readArgs<F extends Fields>(fields: F, raw: unknown): Args<F> {
  if (raw !== undefined && (typeof raw !== 'object' || raw === null || Array.isArray(raw)))
    throw new Refusal('Os dados precisam vir com o nome de cada campo.')
  const given = (raw ?? {}) as Record<string, unknown>
  const unknown = Object.keys(given).filter((name) => !Object.hasOwn(fields, name))
  if (unknown.length)
    throw new Refusal(
      `Campo que não existe: ${unknown.join(', ')}. Os campos são: ${Object.keys(fields).join(', ')}.`,
    )
  const out: Record<string, unknown> = {}
  for (const [name, field] of Object.entries(fields)) {
    const value = given[name]
    if (value === undefined || value === null) {
      if (field.required) throw new Refusal(`Falta o campo "${name}".`)
      continue
    }
    try {
      out[name] = field.read(value)
    } catch (error) {
      if (error instanceof Refusal) throw new Refusal(`O campo "${name}" ${error.message}.`)
      throw error
    }
  }
  return out as Args<F>
}
