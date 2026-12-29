/** O servidor devolve no máximo 1000 linhas por pedido. */
const PAGE = 1000

/** Busca todas as páginas de uma consulta. A ordem precisa ser estável (termine em `id`). */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1)
    if (error) throw error
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE) return rows
  }
}
