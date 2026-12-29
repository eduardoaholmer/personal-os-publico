import { describe, expect, it } from 'vitest'

import { card, category, entry } from './fixtures'
import { type PhraseContext, readPhrase } from './phrase'

// Terça-feira.
const TODAY = '2026-12-22'
const context: PhraseContext = {
  today: TODAY,
  categories: ['mercado', 'restaurantes', 'transporte', 'saude', 'compras', 'lazer', 'casa'].map((id) =>
    category(id === 'saude' ? { id, name: 'Saúde' } : { id }),
  ),
  cards: [card(), card({ id: 'azul', name: 'Azul' })],
  history: [entry({ description: 'Bento', category_id: 'lazer' }), entry({ account_id: 'azul' })],
}
const read = (text: string, patch: Partial<PhraseContext> = {}) => readPhrase(text, { ...context, ...patch })

describe('lançar por frase', () => {
  it('valor, categoria e dia', () => {
    expect(read('mercado 82,40 hoje')).toMatchObject({
      description: 'Mercado',
      cents: 8240,
      kind: 'out',
      day: TODAY,
      category: { id: 'mercado', from: 'name' },
      card: null,
    })
  })

  it.each([
    ['café 12', 1200],
    ['aluguel 1.450', 145_000],
    ['tv 1.899,90', 189_990],
    ['gasolina R$ 120', 12_000],
    ['bônus 5 mil', 500_000],
    ['posto 24h 120', 12_000],
    ['almoço 34.50', 3450],
    ['presente 50 reais', 5000],
    ['camiseta do 10 por 89,90', 8990],
  ])('valor em "%s"', (text, cents) => expect(read(text).cents).toBe(cents))

  it.each([
    ['almoço 34 ontem', '2026-12-21'],
    ['almoço 34 anteontem', '2026-12-20'],
    ['almoço 34 dia 12', '2026-12-12'],
    ['almoço 34 dia 28', '2026-11-28'],
    ['almoço 34 12/11', '2026-11-12'],
    ['almoço 34 5/11/25', '2025-11-05'],
    ['almoço 34 sexta', '2026-12-18'],
    ['almoço 34 na terça', '2026-12-15'],
    ['almoço 34', TODAY],
  ])('dia em "%s"', (text, day) => {
    expect(read(text)).toMatchObject({ day, cents: 3400, description: 'Almoço' })
  })

  it('uma data de dezembro escrita em janeiro é a que passou', () => {
    expect(read('uber 20 28/12', { today: '2027-01-03' }).day).toBe('2026-12-28')
  })

  it('cartão pelo nome, pelo uso mais recente ou por ser parcelado', () => {
    expect(read('tênis 300 no roxinho').card).toEqual({ id: 'cartao' })
    expect(read('tênis 300 no cartão').card).toEqual({ id: 'azul' })
    expect(read('tênis 300 em 3x')).toMatchObject({
      description: 'Tênis',
      cents: 30_000,
      installments: 3,
      card: { id: 'azul' },
    })
    expect(read('tênis 300 no cartão', { cards: [] }).card).toEqual({ id: null })
  })

  it('entrada', () => {
    expect(read('+ 1200 freela')).toMatchObject({
      kind: 'in',
      cents: 120_000,
      description: 'Freela',
      category: null,
    })
    expect(read('salário 5000')).toMatchObject({ kind: 'in', description: 'Salário' })
    expect(read('entrada 200 venda do sofá')).toMatchObject({ kind: 'in', description: 'Venda do sofá' })
  })

  it('conta que se repete', () => {
    expect(read('internet 119,90 todo dia 23')).toMatchObject({
      monthly: { day: 23 },
      cents: 11_990,
      description: 'Internet',
    })
    expect(read('academia 99 todo mês no cartão')).toMatchObject({ monthly: { day: 22 }, card: null })
  })

  it('categoria: o que a pessoa ensinou vale mais que o palpite', () => {
    expect(read('bento 30').category).toEqual({ id: 'lazer', from: 'learned' })
    expect(read('uber 25').category).toEqual({ id: 'transporte', from: 'guess' })
    expect(read('farmácia 36,50').category).toEqual({ id: 'saude', from: 'guess' })
    expect(read('mercado livre 80').category).toEqual({ id: 'compras', from: 'guess' })
    expect(read('coisa 80').category).toBeNull()
  })

  it('acento decomposto (teclado do Mac) não desloca os trechos', () => {
    expect(read('almoço 34 amanhã no cartão'.normalize('NFD')).description).toBe('Almoço amanhã')
  })

  it('vazio não quebra', () => {
    expect(read('')).toMatchObject({ cents: null, description: '', category: null })
  })
})
