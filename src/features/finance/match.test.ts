import { describe, expect, it } from 'vitest'

import { bank, bill, card, category, entry, finance } from './fixtures'
import { buildImport, choose, guessInvoice, lineKeys, planImport, type Target } from './match'
import { type StatementLine } from './statement'
import { type Entry, type FinanceData } from './types'

const TODAY = '2026-12-22'
const DEC = '2026-12-01'
const line = (
  description: string,
  cents: number,
  day = '2026-12-10',
  part?: [number, number],
): StatementLine => ({
  day,
  cents,
  description,
  installment: part?.[0] ?? null,
  installments: part?.[1] ?? null,
})
const toBank: Target = { account: { id: 'conta' }, kind: 'bank', month: DEC }
const toCard: Target = { account: { id: 'cartao' }, kind: 'card', month: DEC }
const categories = ['mercado', 'saude', 'compras'].map((id) => category({ id }))
const plan = (lines: StatementLine[], data: Partial<FinanceData> = {}, target = toBank) =>
  planImport(lines, target, finance({ accounts: [bank(), card()], categories, ...data }), TODAY)

describe('conferir o extrato', () => {
  it('o mesmo arquivo de novo: tudo já está aqui', () => {
    const lines = [line('PADARIA', -1200), line('PADARIA', -1200), line('MERCADO', -8240)]
    const data = finance({ accounts: [bank()], categories })
    const { entries } = buildImport(planImport(lines, toBank, data, TODAY), 'conta', toBank, data)
    expect(entries).toHaveLength(3)
    // Duas compras iguais no mesmo dia são duas; importar outra vez não vira quatro.
    expect(new Set(entries.map((e) => e.import_key)).size).toBe(3)
    const saved = entries.map((e) => entry({ ...e }))
    expect(plan(lines, { entries: saved }).map((r) => r.state)).toEqual(['here', 'here', 'here'])
    expect(
      plan([...lines, line('PADARIA', -1200)], { entries: saved }).filter((r) => r.state === 'new'),
    ).toHaveLength(1)
  })

  it('a mesma linha em outra conta é outro lançamento', () => {
    const [key] = lineKeys([line('TARIFA', -1000)])
    const other = entry({
      account_id: 'outra',
      import_key: key ?? null,
      amount_cents: 1000,
      description: 'TARIFA',
    })
    expect(plan([line('TARIFA', -1000)], { entries: [other] })[0]?.state).toBe('new')
  })

  it('o que foi digitado antes é ligado, não repetido', () => {
    const typed = entry({ id: 'typed', amount_cents: 3650, description: 'Farmácia', day: '2026-12-09' })
    const rows = plan([line('FARMACIA SAO JOAO', -3650)], { entries: [typed] })
    expect(rows[0]).toMatchObject({ state: 'here', include: false, match: { id: 'typed' } })
    const built = buildImport(rows, 'conta', toBank, finance())
    expect(built.entries).toEqual([])
    expect(built.links).toEqual([{ id: 'typed', account_id: 'conta', import_key: rows[0]?.key }])
  })

  describe('direto do banco', () => {
    const live = (ref: string | null, ...rest: Parameters<typeof line>) => ({ ...line(...rest), ref })
    const saved = (lines: StatementLine[], patch: Partial<Entry> = {}) =>
      lines.map((l, i) =>
        entry({
          id: `s${i}`,
          account_id: 'conta',
          day: l.day,
          amount_cents: Math.abs(l.cents),
          description: l.description,
          import_key: lineKeys(lines)[i] ?? null,
          ...patch,
        }),
      )
    const states = (lines: StatementLine[], entries: Entry[], target = toBank) =>
      plan(lines, { entries }, target).map((r) => r.state)

    it('buscar de novo não repete, mesmo que o texto mude', () => {
      expect(states([live('a', 'Padaria do Zé', -1200)], saved([live('a', 'PADARIA', -1200)]))).toEqual([
        'here',
      ])
    })

    it('o que veio do arquivo não entra de novo pelo banco, nem troca de chave', () => {
      const entries = saved([line('PAD*ZE', -1200)])
      const rows = plan([live('a', 'Padaria do Zé', -1200)], { entries })
      expect(rows[0]).toMatchObject({ state: 'here', match: { id: 's0' } })
      expect(buildImport(rows, 'conta', toBank, finance()).links).toEqual([])
      expect(states([line('PAD*ZE', -1200)], saved([live('a', 'Padaria do Zé', -1200)]))).toEqual(['here'])
    })

    it('o banco trocou o id: é a mesma linha só se o dia e o texto forem iguais', () => {
      const entries = saved([live('a', 'PADARIA', -1200)])
      expect(states([live('b', 'PADARIA', -1200)], entries)).toEqual(['here'])
      expect(states([live('b', 'FARMACIA', -1200)], entries)).toEqual(['new'])
      // As duas chegaram: são duas compras.
      expect(states([live('a', 'PADARIA', -1200), live('b', 'PADARIA', -1200)], entries)).toEqual([
        'here',
        'new',
      ])
    })

    it('a passagem de ontem não engole a de hoje', () => {
      const entries = saved([line('ONIBUS', -500, '2026-12-09')])
      const rows = plan(
        [live('hoje', 'Ônibus', -500, '2026-12-10'), live('ontem', 'Ônibus', -500, '2026-12-09')],
        { entries },
      )
      expect(rows.map((r) => [r.line.ref, r.state])).toEqual([
        ['hoje', 'new'],
        ['ontem', 'here'],
      ])
    })

    it('a parcela é a mesma pelo número, em qualquer dia', () => {
      const bought = saved([line('LOJA', -5000, '2026-11-20', [2, 6])], {
        account_id: 'cartao',
        month: DEC,
        installment: 2,
        installments: 6,
      })
      expect(states([live('a', 'Loja', -5000, '2026-12-05', [2, 6])], bought, toCard)).toEqual(['here'])
      expect(states([live('a', 'Loja', -5000, '2026-12-05', [2, 3])], bought, toCard)).toEqual(['new'])
    })
  })

  it('um lançamento digitado só responde por uma linha', () => {
    const typed = entry({ amount_cents: 1200, description: 'Café' })
    expect(
      plan([line('CAFE', -1200), line('CAFE', -1200)], { entries: [typed] }).map((r) => r.state),
    ).toEqual(['here', 'new'])
  })

  it('compra do cartão não se confunde com débito de mesmo valor', () => {
    const typed = entry({ amount_cents: 1200, account_id: 'cartao' })
    expect(plan([line('CAFE', -1200)], { entries: [typed] })[0]?.state).toBe('new')
  })

  it('pagamento de fatura: acha o cartão pelo valor e não conta como gasto', () => {
    const accounts = [bank(), card(), card({ id: 'azul', name: 'Azul' })]
    const bought = entry({ amount_cents: 61_040, account_id: 'azul', month: DEC })
    const [row] = plan([line('PAGAMENTO FATURA', -61_040, '2026-12-16')], { accounts, entries: [bought] })
    expect(row).toMatchObject({
      state: 'payment',
      include: true,
      choice: { to: 'payment', cardId: 'azul', month: DEC },
    })
    const [unknown] = plan([line('PAGTO CARTAO CREDITO', -500, '2026-12-16')], { accounts })
    expect(unknown?.choice).toMatchObject({ to: 'payment', cardId: null })
    const built = buildImport(row ? [row] : [], 'conta', toBank, finance())
    expect(built.entries[0]).toMatchObject({ kind: 'payment', pays_card_id: 'azul', category_id: null })
  })

  it('conta do mês: pelo valor, ou pelo lugar quando o valor muda', () => {
    const power = bill({ id: 'energia', name: 'Energia', amount_cents: 14_830, starts_on: '2026-01-15' })
    const [byValue] = plan([line('CIA ELETRICA', -14_830, '2026-12-14')], { bills: [power] })
    expect(byValue).toMatchObject({ from: 'bill', choice: { to: 'bill', id: 'energia', month: DEC } })
    const before = entry({ day: '2026-11-14', bill_id: 'energia', description: 'CIA ELETRICA 11' })
    const [learned] = plan([line('CIA ELETRICA 12', -17_100, '2026-12-14')], {
      bills: [power],
      entries: [before],
    })
    expect(learned).toMatchObject({ from: 'learned', choice: { to: 'bill', id: 'energia', month: DEC } })
    // Já paga: a linha é um gasto comum.
    const paid = entry({ day: '2026-12-02', bill_id: 'energia', import_key: 'x', account_id: 'conta' })
    expect(
      plan([line('CIA ELETRICA', -14_830, '2026-12-14')], { bills: [power], entries: [paid] })[0]?.choice.to,
    ).not.toBe('bill')
  })

  it('aprende a categoria e a transferência entre contas', () => {
    const entries = [
      entry({ description: 'LIVRARIA CENTRAL', category_id: 'saude', day: '2026-11-01' }),
      entry({ description: 'Pix para EU MESMO', kind: 'transfer', day: '2026-11-01' }),
    ]
    const rows = plan(
      [line('LIVRARIA CENTRAL 02', -5890), line('Pix para EU MESMO', -10_000), line('XPTO', -100)],
      { entries },
    )
    expect(rows.map((r) => [r.choice.to, r.from])).toEqual([
      ['category', 'learned'],
      ['transfer', 'learned'],
      ['none', null],
    ])
  })

  it('escolher uma vez vale para o mesmo lugar', () => {
    const rows = plan([line('XPTO 01', -100), line('XPTO 02', -200), line('OUTRO', -300)])
    const next = choose(rows, rows[0]?.id ?? '', { to: 'category', id: 'saude' })
    expect(next.map((r) => r.choice.to)).toEqual(['category', 'category', 'none'])
  })
})

describe('fatura', () => {
  it('descobre qual é pelas compras à vista', () => {
    const lines = [
      line('A', -100, '2026-11-25'),
      line('B', -100, '2026-12-02'),
      line('C', -100, '2026-08-02', [4, 10]),
      line('D', -100, '2026-08-02', [4, 10]),
      line('E', -100, '2026-08-02', [4, 10]),
    ]
    expect(guessInvoice(lines, card())).toBe(DEC)
  })

  it('o pagamento da fatura anterior fica de fora; estorno entra', () => {
    const rows = plan([line('Pagamento recebido', 61_040), line('Estorno loja', 1000)], {}, toCard)
    expect(rows.map((r) => [r.state, r.include])).toEqual([
      ['payment', false],
      ['new', true],
    ])
  })

  it('parcelas futuras entram nas próximas faturas, uma vez só', () => {
    const data = finance({ accounts: [card()], categories })
    const november = { ...toCard, month: '2026-11-01' }
    const first = buildImport(
      planImport([line('LOJA', -10_000, '2026-11-02', [1, 3])], november, data, TODAY),
      'cartao',
      november,
      data,
    )
    expect(first.future).toBe(2)
    expect(first.entries.map((e) => [e.month, e.installment, e.import_key === null])).toEqual([
      ['2026-11-01', 1, false],
      ['2026-12-01', 2, true],
      ['2027-01-01', 3, true],
    ])
    const saved = { ...data, entries: first.entries.map((e) => entry({ ...e })) }
    // A fatura seguinte chega com um centavo de diferença: é a parcela que já estava aqui.
    const rows = planImport([line('LOJA', -9_999, '2026-11-02', [2, 3])], toCard, saved, TODAY)
    expect(rows[0]).toMatchObject({ state: 'here', match: { installment: 2 } })
    expect(buildImport(rows, 'cartao', toCard, saved)).toMatchObject({ entries: [], future: 0 })
  })
})
