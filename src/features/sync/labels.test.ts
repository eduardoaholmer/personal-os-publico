import { describe, expect, it } from 'vitest'

import { conflictTitle, fieldLabel, formatValue, itemMeta } from './labels'

const context = { timeZone: 'America/Sao_Paulo', names: { w1: 'Pessoal' } }
const text = (field: string, value: unknown) => formatValue(field, value, context).replace(/\u00a0/g, ' ')

describe('fila de sincronização: finanças', () => {
  it('diz o que é cada item, sem mostrar o valor', () => {
    const meta = (table: string, kind = 'insert', trashed = false) => itemMeta({ table, kind, trashed })
    expect(meta('finance_entries')).toBe('Lançamento novo')
    expect(meta('finance_bills', 'update')).toBe('Conta editada')
    expect(meta('finance_categories', 'update', true)).toBe('Categoria apagada')
    expect(conflictTitle('finance_accounts')).toBe('Este cartão mudou em dois aparelhos')
  })

  it('escreve dinheiro, dia e vínculo de um jeito legível', () => {
    expect(fieldLabel('amount_cents')).toBe('Valor')
    expect(text('amount_cents', 123_456)).toBe('R$ 1.234,56')
    expect(text('limit_cents', null)).toBe('Vazio')
    expect(text('due_day', 26)).toBe('26')
    expect(text('category_id', '3f0b7c1e-1111-4222-8333-944455556666')).toBe('Outro item')
    expect(text('workspace_id', 'w1')).toBe('Pessoal')
  })
})

it('ideias e links: nomes e escolhas em português', () => {
  const meta = (table: string, kind = 'insert', trashed = false) => itemMeta({ table, kind, trashed })
  expect(meta('ideas')).toBe('Ideia nova')
  expect(meta('saved_links', 'update', true)).toBe('Link apagado')
  expect(conflictTitle('ideas')).toBe('Esta ideia mudou em dois aparelhos')
  expect(text('stage', 'evaluating')).toBe('Em avaliação')
  expect(text('kind', 'shortcut')).toBe('Atalho')
  // Todo campo que a pessoa pode mudar tem nome na tela de conflito.
  for (const field of [
    'title',
    'notes',
    'stage',
    'looked_at',
    'url',
    'kind',
    'read_at',
    'position',
    'became_at',
  ])
    expect(fieldLabel(field), field).not.toBe(field)
})

it('decisões e arquivos de projeto: nomes em português', () => {
  const meta = (table: string, kind = 'insert', trashed = false) => itemMeta({ table, kind, trashed })
  expect(meta('project_decisions')).toBe('Decisão nova')
  expect(meta('project_files', 'update', true)).toBe('Arquivo excluído')
  expect(conflictTitle('project_decisions')).toBe('Esta decisão mudou em dois aparelhos')
  expect(text('options', ['Plano grátis', 'Servidor próprio'])).toBe('Plano grátis, Servidor próprio')
  expect(text('links', [{ label: 'Protótipo', url: 'https://exemplo.com' }])).toBe('Protótipo')
  for (const field of ['question', 'options', 'choice', 'reason', 'due_on', 'milestone_id', 'decided_at'])
    expect(fieldLabel(field), field).not.toBe(field)
})
