/** Mesclagem por campo entre a minha alteração e a versão atual do servidor. */
export type FieldConflict = { field: string; mine: unknown; theirs: unknown }

/** O Postgres devolve jsonb com as chaves em outra ordem: a comparação não pode depender dela. */
const sorted = (_key: string, value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
    : value

/** Um instante, como o app escreve ("…12.345Z") ou como o Postgres devolve ("…12.345+00:00"). */
const INSTANT = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d(:?\d\d)?)$/
const instantOf = (value: unknown) =>
  typeof value === 'string' && INSTANT.test(value) ? Date.parse(value) : NaN

export const same = (a: unknown, b: unknown) =>
  instantOf(a) === instantOf(b) || JSON.stringify(a ?? null, sorted) === JSON.stringify(b ?? null, sorted)

/** Listas que são conjuntos: o que cada lado pôs ou tirou se soma, sem escolha. */
const SETS = new Set(['recurrence_skip'])

/** "A última vez que…" e "lido em": com data dos dois lados não há o que escolher, vale a mais recente. */
const LATEST = new Set(['looked_at', 'read_at'])

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

function mergeSet(mine: unknown, base: unknown, theirs: unknown): unknown[] {
  const [after, before, server] = [listOf(mine), listOf(base), listOf(theirs)]
  return [
    ...server.filter((item) => after.includes(item) || !before.includes(item)),
    ...after.filter((item) => !before.includes(item) && !server.includes(item)),
  ].sort()
}

type Item = Record<string, unknown>

/** Listas de itens com identidade: cada item se mescla sozinho; se os dois mudaram, vale o meu. */
const KEYED: Record<string, (item: Item) => string> = {
  // Exercícios de uma ficha e séries feitas num treino.
  exercises: (item) => String(item.id),
  entries: (item) => `${String(item.exercise)}:${String(item.n)}`,
  // Aulas de um curso: marcar uma no celular e outra no computador vale as duas.
  lessons: (item) => String(item.id),
  // Pausas de um hábito.
  pauses: (item) => String(item.from),
  // Links de um projeto: um guardado em cada aparelho são dois links.
  links: (item) => String(item.url),
}

function mergeKeyed(key: (item: Item) => string, mine: unknown, base: unknown, theirs: unknown): Item[] {
  const items = (value: unknown) => new Map((listOf(value) as Item[]).map((item) => [key(item), item]))
  const [after, before, server] = [items(mine), items(base), items(theirs)]
  const out: Item[] = []
  // Na minha ordem; depois, o que só existe do outro lado.
  for (const id of new Set([...after.keys(), ...server.keys()])) {
    const untouched = same(after.get(id), before.get(id))
    const item = untouched ? server.get(id) : after.get(id)
    if (item) out.push(item)
  }
  return out
}

/**
 * patch: os campos que eu mudei; base: o valor desses campos quando eu editei;
 * server: o registro como está no servidor agora.
 * - o outro lado não mexeu no campo (servidor = base): vale o meu;
 * - os dois chegaram ao mesmo valor: nada a fazer;
 * - os dois mudaram o mesmo campo para valores diferentes: conflito, a pessoa escolhe.
 * Campos que só o outro lado mudou nem entram no patch, então se juntam sozinhos.
 */
export function mergeFields(
  patch: Record<string, unknown>,
  base: Record<string, unknown>,
  server: Record<string, unknown>,
): { apply: Record<string, unknown>; conflicts: FieldConflict[] } {
  const apply: Record<string, unknown> = {}
  const conflicts: FieldConflict[] = []
  for (const [field, mine] of Object.entries(patch)) {
    const theirs = server[field]
    if (same(theirs, mine)) continue
    if (SETS.has(field) && field in base) {
      const merged = mergeSet(mine, base[field], theirs)
      if (!same(merged, theirs)) apply[field] = merged
    } else if (KEYED[field] && field in base) {
      const merged = mergeKeyed(KEYED[field], mine, base[field], theirs)
      if (!same(merged, theirs)) apply[field] = merged
    } else if (!(field in base) || same(theirs, base[field])) apply[field] = mine
    else if (LATEST.has(field) && instantOf(mine) && instantOf(theirs)) {
      if (instantOf(mine) > instantOf(theirs)) apply[field] = mine
    } else conflicts.push({ field, mine, theirs })
  }
  return { apply, conflicts }
}
