import { dehydrate, QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import { persistRules } from './query'

it('gravação em espera não entra no cache guardado: voltaria travada', async () => {
  const client = new QueryClient()
  client.setQueryData(['tasks'], [])
  const options = { scope: { id: 'x' }, mutationFn: () => new Promise(() => {}) }
  void client.getMutationCache().build(client, options).execute(undefined)
  void client.getMutationCache().build(client, options).execute(undefined)
  await Promise.resolve()
  expect(dehydrate(client).mutations).toHaveLength(1)

  const saved = dehydrate(client, persistRules)
  expect(saved.mutations).toEqual([])
  expect(saved.queries).toHaveLength(1)
})

it('Finanças não entram no cache guardado no aparelho', () => {
  const client = new QueryClient()
  client.setQueryData(['finance_entries'], [{ id: 'l1', amount_cents: 8240 }])
  client.setQueryData(['tasks'], [])
  expect(dehydrate(client, persistRules).queries.map((q) => q.queryKey)).toEqual([['tasks']])
})

it('o que a consulta marca para não guardar fica só na memória', async () => {
  const client = new QueryClient()
  const link = (key: string, meta?: { persist: boolean }) =>
    client.fetchQuery({ queryKey: [key], queryFn: () => 'https://arquivos.test/a', meta })
  await Promise.all([link('project_file_link', { persist: false }), link('projects')])
  expect(dehydrate(client, persistRules).queries.map((q) => q.queryKey)).toEqual([['projects']])
})
