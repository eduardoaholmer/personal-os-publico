import { describe, expect, it } from 'vitest'

import { type BankAccount, bankLabel, invoiceOf, toStatement } from './bank'
import { orient } from './statement'

const account = (patch: Partial<BankAccount> = {}): BankAccount => ({
  id: 'a',
  kind: 'bank',
  name: 'Conta',
  code: '260',
  institution: null,
  closing_day: null,
  due_day: null,
  updated_at: null,
  ...patch,
})
const line = (description: string, patch = {}) => ({
  ref: 'r',
  day: '2026-12-10',
  cents: -1200,
  description,
  installment: null,
  installments: null,
  bill_id: null,
  ...patch,
})
const read = (lines: ReturnType<typeof line>[], kind: 'bank' | 'card' = 'bank') =>
  toStatement(account({ kind }), {
    lines,
    bills: [{ id: 'f1', due: '2026-12-26', total_cents: 10_000 }],
  })

describe('extrato do banco', () => {
  it('reconhece o banco pelo código, senão pelo nome que veio', () => {
    expect(bankLabel(account())).toBe('Nubank')
    expect(bankLabel(account({ code: '999', institution: 'Banco Novo' }))).toBe('Banco Novo')
    expect(bankLabel(account({ code: null, name: 'Conta Azul' }))).toBe('Conta Azul')
  })

  it('limpa o texto como no arquivo, sem CPF', () => {
    const texts = read([
      line('Transferência enviada|ANA SOUZA'),
      line('Transferência recebida pelo Pix - ANA - 111.222.333-44'),
      line(''),
      line('', { cents: 500 }),
    ]).lines.map((l) => l.description)
    expect(texts).toEqual(['Pix para ANA SOUZA', 'Pix de ANA', 'Saída', 'Entrada'])
  })

  it('no cartão, a parcela vale pelo número do banco ou pelo texto', () => {
    const [stated, written] = read(
      [line('LOJA - Parcela 2/6', { installment: 2, installments: 6 }), line('LOJA 3/6')],
      'card',
    ).lines
    expect(stated).toMatchObject({ description: 'LOJA', installment: 2, installments: 6 })
    expect(written).toMatchObject({ description: 'LOJA', installment: 3, installments: 6 })
  })

  it('a fatura é a do banco; aberta, a do dia da compra', () => {
    const { lines, totals } = read([line('A', { bill_id: 'f1' }), line('B', { day: '2026-12-20' })], 'card')
    const days = { closing_day: 16, due_day: 26 }
    expect(lines.map((l) => invoiceOf(l, days))).toEqual(['2026-12-01', '2027-01-01'])
    expect(totals).toEqual({ '2026-12-01': 10_000 })
  })

  it('o sentido já vem certo: uma fatura só de estorno não se inverte', () => {
    expect(orient(read([line('ESTORNO', { cents: 900 })], 'card'), 'card')[0]?.cents).toBe(900)
  })
})
