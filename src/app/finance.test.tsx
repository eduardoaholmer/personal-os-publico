import { type Session } from '@supabase/supabase-js'
import { onlineManager } from '@tanstack/react-query'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { seedCalendar, wideScreen } from '@/test/calendar-fixtures'
import { createFakeDb, type FakeDb, fakeClient } from '@/test/fake-supabase'
import { renderApp } from '@/test/render-app'

const h = vi.hoisted(() => ({
  db: undefined as unknown as FakeDb,
  listener: undefined as ((event: string, session: unknown) => void) | undefined,
  auth: {
    onAuthStateChange: (callback: (event: string, session: unknown) => void) => {
      h.listener = callback
      return { data: { subscription: { unsubscribe: () => {} } } }
    },
    signOut: async () => ({ error: null }),
  },
}))

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  getSupabase: () => fakeClient(h.db, h.auth),
}))

type Row = Record<string, unknown>
const STAMP = '2026-12-01T00:00:00Z'
const base = { user_id: 'u1', deleted_at: null, created_at: STAMP, updated_at: STAMP }
const add = (table: string, row: Row) => {
  ;(h.db.tables[table] ??= []).push({ ...base, ...row })
}
const rows = (table: string) => (h.db.tables[table] ?? []).filter((r) => !r.deleted_at)

function addCategory(id: string, name: string, icon: string, limit: number | null = null) {
  add('finance_categories', {
    id,
    name,
    icon,
    limit_cents: limit,
    position: rows('finance_categories').length,
  })
}
const addBill = (id: string, name: string, cents: number, startsOn: string, kind = 'out') =>
  add('finance_bills', {
    id,
    name,
    kind,
    amount_cents: cents,
    starts_on: startsOn,
    every_months: 1,
    ends_on: null,
    remind_days: null,
  })
const addCard = () =>
  add('finance_accounts', {
    id: 'cartao',
    kind: 'card',
    name: 'Roxo',
    closing_day: 16,
    due_day: 26,
    limit_cents: 500_000,
    remind_days: 2,
  })
const addEntry = (id: string, description: string, cents: number, day: string, patch: Row = {}) =>
  add('finance_entries', {
    id,
    kind: 'out',
    description,
    amount_cents: cents,
    day,
    month: `${day.slice(0, 7)}-01`,
    account_id: null,
    category_id: null,
    bill_id: null,
    pays_card_id: null,
    installment: null,
    installments: null,
    group_id: null,
    import_id: null,
    import_key: null,
    ...patch,
  })

function seedMonth() {
  addCategory('mercado', 'Mercado', 'mercado', 80_000)
  addCategory('saude', 'Saúde', 'saude')
  addBill('internet', 'Internet', 11_990, '2026-12-23')
  addEntry('salario', 'Salário', 500_000, '2026-12-01', { kind: 'in' })
  addEntry('m1', 'Mercado da esquina', 20_000, '2026-12-10', { category_id: 'mercado' })
}

function open(path: string) {
  const app = renderApp(path)
  act(() => h.listener?.('INITIAL_SESSION', { user: { id: 'u1', email: 'ana@exemplo.test' } } as Session))
  return app
}
/** O texto com espaços normais: "R$ 1.234" usa um que não quebra linha. */
const said = (element: HTMLElement) => (element.textContent ?? '').replace(/\u00a0/g, ' ')
// A primeira abertura carrega a tela inteira, e o computador pode estar ocupado.
const region = (name: string) => screen.findByRole('region', { name }, { timeout: 4000 })
const table = () => region('Dezembro')
const field = () => screen.findByRole('textbox', { name: 'O que você gastou?' })

const ofx = (lines: Array<[string, string, string]>) =>
  new File(
    [
      `OFXHEADER:100\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKACCTFROM><BANKID>0260</BANKACCTFROM><BANKTRANLIST>${lines
        .map(([day, value, memo]) => `<STMTTRN><DTPOSTED>${day}<TRNAMT>${value}<MEMO>${memo}</STMTTRN>`)
        .join('')}</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`,
    ],
    'extrato.ofx',
  )

beforeEach(() => {
  // Terça, 22 dez 2026, 9h em São Paulo.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-22T12:00:00Z'))
  localStorage.clear()
  useToastStore.setState({ toasts: [] })
  h.db = createFakeDb()
  seedCalendar(h.db)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  onlineManager.setOnline(true)
})

describe('primeiro uso', () => {
  it('diz quanto entra e o que sai, vê a conta na hora e começa', async () => {
    const user = userEvent.setup()
    h.db.rpc.finance_start = () => {
      addCategory('mercado', 'Mercado', 'mercado')
      return null
    }
    open('/financas')
    const box = await region('Primeira vez')
    await user.click(within(box).getByRole('button', { name: 'Começar' }))
    expect(within(box).getByText('Escreva o valor, como 7800.')).toBeInTheDocument()
    await user.type(within(box).getByLabelText('O que entra'), '5000')
    await user.type(within(box).getByLabelText(/^O que sai todo mês/), 'aluguel 1500 dia 5, luz 90,50 dia 28')
    // Restam dez dias, contando hoje.
    expect(said(box)).toContain('R$ 340 por dia, até dia 31')
    expect(said(box)).toContain('R$ 3.410 livres')
    await user.click(within(box).getByRole('button', { name: 'Começar' }))
    expect(said(await table())).toContain('Livre até dia 31: R$ 3.410')
    expect(rows('finance_bills').map((b) => [b.kind, b.name, b.amount_cents, b.starts_on])).toEqual([
      ['in', 'Renda', 500_000, '2026-12-01'],
      ['out', 'Aluguel', 150_000, '2026-12-05'],
      ['out', 'Luz', 9_050, '2026-12-28'],
    ])
    // O que já passou entra como pago; o que ainda vence fica em aberto.
    expect(rows('finance_entries').map((e) => [e.description, e.day])).toEqual([
      ['Renda', '2026-12-01'],
      ['Aluguel', '2026-12-05'],
    ])
  })

  it('também dá para começar sem dizer nada', async () => {
    const user = userEvent.setup()
    h.db.rpc.finance_start = () => {
      addCategory('mercado', 'Mercado', 'mercado')
      return null
    }
    open('/financas')
    await user.click(await screen.findByRole('button', { name: 'Começar sem isso' }))
    expect(said(await table())).toContain('Nada entrou em dezembro ainda')
    expect(screen.getByRole('button', { name: 'Cadastrar cartão' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cadastrar conta' })).toBeInTheDocument()
  })

  it('erro ao carregar explica e tenta de novo', async () => {
    const user = userEvent.setup()
    seedMonth()
    h.db.failNext.finance_entries = 'caiu'
    open('/financas')
    expect(await screen.findByText('Não deu para carregar as finanças')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await table()).toBeInTheDocument()
  })
})

describe('o mês', () => {
  it('os números fecham: entrou menos contas, dia a dia e cartão é o que está livre', async () => {
    seedMonth()
    addCard()
    addEntry('livro', 'Livraria', 10_000, '2026-12-03', { account_id: 'cartao' })
    open('/financas')
    const text = said(await table())
    expect(text).toContain('Entraram R$ 5.000')
    expect(text).toContain('Contas R$ 120')
    expect(text).toContain('Dia a dia R$ 200')
    expect(text).toContain('Cartão R$ 100')
    expect(text).toContain('Livre R$ 4.580')
    // Dividido pelos dez dias que faltam, contando hoje. Conta fixa e fatura já saíram.
    expect(text).toContain('R$ 458')
    expect(text).toContain('dá para gastar hoje')
  })

  it('cada dia conta o que teve nele', async () => {
    const user = userEvent.setup()
    seedMonth()
    open('/financas')
    const days = await screen.findByRole('slider', { name: 'Dias de dezembro' })
    expect(days).toHaveAttribute('aria-valuetext', 'Hoje: nenhum gasto.')
    act(() => days.focus())
    await user.keyboard('{ArrowRight}')
    expect(days.getAttribute('aria-valuetext')).toMatch(/^Amanhã: .* Internet vence neste dia\.$/)
    await user.keyboard('{Home}')
    expect(days).toHaveAttribute('aria-valuenow', '1')
    await user.keyboard('{Escape}')
    expect(days).toHaveAttribute('aria-valuenow', '22')
  })

  it('marca a conta como paga, ajusta o valor e desmarca', async () => {
    const user = userEvent.setup()
    seedMonth()
    open('/financas')
    const paid = { name: 'Internet: pago' }
    await user.click(await screen.findByRole('checkbox', paid))
    await waitFor(() =>
      expect(rows('finance_entries').find((e) => e.bill_id === 'internet')).toMatchObject({
        kind: 'out',
        amount_cents: 11_990,
        day: '2026-12-22',
        month: '2026-12-01',
      }),
    )
    expect(screen.getByRole('checkbox', paid)).toBeChecked()

    await user.click(await screen.findByRole('button', { name: 'Ajustar valor' }))
    const form = await screen.findByRole('dialog', { name: 'Editar lançamento' })
    const amount = within(form).getByLabelText('Valor')
    await user.clear(amount)
    await user.type(amount, '125,50')
    await user.click(within(form).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(rows('finance_entries').find((e) => e.bill_id === 'internet')?.amount_cents).toBe(12_550),
    )

    await user.click(screen.getByRole('checkbox', paid))
    await waitFor(() => expect(rows('finance_entries').some((e) => e.bill_id === 'internet')).toBe(false))
  })

  it('no painel da conta, paga com o valor certo deste mês', async () => {
    const user = userEvent.setup()
    seedMonth()
    open('/financas?vencimento=internet')
    const sheet = await screen.findByRole('dialog', { name: 'Internet' })
    await user.click(within(sheet).getByRole('button', { name: 'Mudar o valor' }))
    const amount = within(sheet).getByLabelText('Valor deste mês')
    await user.clear(amount)
    await user.type(amount, '99,90')
    act(() => within(sheet).getByRole('button', { name: 'Deslize quando pagar' }).focus())
    await user.keyboard('{Enter}')
    await waitFor(() =>
      expect(rows('finance_entries').find((e) => e.bill_id === 'internet')?.amount_cents).toBe(9_990),
    )
    expect(rows('finance_bills')[0]?.amount_cents).toBe(11_990)
  })

  it('esconde os valores e lembra da escolha', async () => {
    const user = userEvent.setup()
    seedMonth()
    open('/financas')
    const box = await table()
    await user.click(screen.getByRole('button', { name: 'Esconder valores' }))
    expect(said(screen.getByRole('main'))).not.toMatch(/R\$ \d/)
    expect(said(box)).toContain('R$ •••')
    expect(localStorage.getItem('personal-os:finance-hidden')).toContain('true')
    await user.click(screen.getByRole('button', { name: 'Esconder valores' }))
    expect(said(box)).toContain('R$ 5.000')
  })

  it('outro mês fica no endereço e tem o caminho de volta', async () => {
    const user = userEvent.setup()
    seedMonth()
    const { router } = open('/financas')
    await table()
    await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(router.state.location.search).toBe('?mes=2026-11')
    expect(await screen.findByRole('heading', { level: 1, name: 'Novembro 2026' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Este mês' }))
    expect(router.state.location.search).toBe('')
  })
})

describe('lançar', () => {
  it('a frase vira lançamento com Enter, e o campo fica pronto para o próximo', async () => {
    const user = userEvent.setup()
    wideScreen()
    seedMonth()
    const { router } = open('/financas')
    const input = await field()
    await user.type(input, 'farmácia{Enter}')
    expect(screen.getByText('! Falta o valor. Por exemplo: mercado 82,40.')).toBeInTheDocument()
    await user.type(input, ' 36,50 ontem{Enter}')
    await waitFor(() =>
      expect(rows('finance_entries').at(-1)).toMatchObject({
        description: 'Farmácia',
        amount_cents: 3650,
        day: '2026-12-21',
        month: '2026-12-01',
        category_id: 'saude',
      }),
    )
    expect(input).toHaveValue('')
    expect(input).toHaveFocus()
    // O que a pessoa escreve nunca vai para o endereço.
    expect(router.state.location.search).toBe('')
  })

  it('antes de lançar, diz o que vai acontecer com o dia', async () => {
    const user = userEvent.setup()
    seedMonth()
    open('/financas')
    const input = await field()
    const reading = () => said(document.getElementById('leitura') as HTMLElement)
    await user.type(input, 'mercado 68')
    expect(reading()).toBe('Mercado, R$ 68,00, em Mercado. Sobram R$ 400 para hoje.')
    await user.clear(input)
    await user.type(input, 'mercado 900')
    expect(reading()).toMatch(/! Passa R\$ 432 de hoje\. Os outros dias ficam com R\$ 420\.$/)
    await user.clear(input)
    await user.type(input, '+ freela 1000')
    expect(reading()).toBe('Freela, R$ 1.000,00 entrando. Cada dia passa a ter R$ 568.')
  })

  it('nos campos, vem o que já foi escrito, e o limite avisa antes', async () => {
    const user = userEvent.setup()
    seedMonth()
    open('/financas')
    await user.type(await field(), 'mercado 650 ontem')
    await user.click(screen.getByRole('button', { name: 'Preencher campos' }))
    const sheet = await screen.findByRole('dialog', { name: 'Lançar' })
    expect(within(sheet).getByLabelText('Valor')).toHaveValue('650,00')
    expect(within(sheet).getByLabelText('O que foi')).toHaveValue('Mercado')
    expect(within(sheet).getByLabelText('Dia')).toHaveValue('2026-12-21')
    expect(within(sheet).getByLabelText('Categoria')).toHaveDisplayValue('Mercado')
    expect(said(sheet)).toContain('! Mercado passa R$ 50 do limite.')
    await user.click(within(sheet).getByRole('button', { name: 'Lançar' }))
    await waitFor(() =>
      expect(rows('finance_entries').at(-1)).toMatchObject({ day: '2026-12-21', amount_cents: 65_000 }),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await field()).toHaveValue('')
  })

  it('o atalho da busca abre os campos vazios', async () => {
    const user = userEvent.setup()
    seedMonth()
    open('/financas?lancar=1')
    const sheet = await screen.findByRole('dialog', { name: 'Lançar' })
    await user.click(within(sheet).getByRole('button', { name: 'Lançar' }))
    expect(within(sheet).getByLabelText('Valor')).toHaveAttribute('aria-invalid', 'true')
    expect(rows('finance_entries')).toHaveLength(2)
  })

  it('parcela no cartão: uma por fatura, a partir da que recebe a compra', async () => {
    const user = userEvent.setup()
    seedMonth()
    addCard()
    open('/financas')
    const input = await field()
    await user.type(input, 'tênis 100 em 3x')
    expect(said(document.getElementById('leitura') as HTMLElement)).toContain(
      'Vai na fatura de janeiro, em 3 vezes de R$ 33,33. Hoje não muda.',
    )
    await user.keyboard('{Enter}')
    await waitFor(() => expect(rows('finance_entries').filter((e) => e.installments === 3)).toHaveLength(3))
    const parts = rows('finance_entries').filter((e) => e.installments === 3)
    expect(parts.map((e) => [e.month, e.amount_cents])).toEqual([
      ['2027-01-01', 3334],
      ['2027-02-01', 3333],
      ['2027-03-01', 3333],
    ])
    // Na lista, uma compra só, com o valor inteiro.
    const list = screen.getByRole('region', { name: 'Lançamentos' })
    expect(within(list).getAllByRole('button', { name: /^Tênis/ })).toHaveLength(1)
    expect(said(within(list).getByRole('button', { name: /^Tênis/ }))).toMatch(/cartão em 3x R\$ 100,00$/)

    // Apagar pergunta: só esta ou a compra inteira.
    const { router } = open(`/financas?lancamento=${String(parts[0]?.id)}`)
    const form = await screen.findByRole('dialog', { name: 'Editar lançamento' })
    await user.click(within(form).getByRole('button', { name: 'Apagar' }))
    await user.click(within(form).getByRole('button', { name: 'Todas as 3' }))
    await waitFor(() => expect(rows('finance_entries').some((e) => e.installments === 3)).toBe(false))
    expect(router.state.location.search).toBe('')
  })

  it('"todo dia 5" vira conta, e não um gasto de hoje', async () => {
    const user = userEvent.setup()
    seedMonth()
    open('/financas')
    await user.type(await field(), 'academia 99,90 todo dia 28{Enter}')
    await waitFor(() =>
      expect(rows('finance_bills').at(-1)).toMatchObject({
        name: 'Academia',
        amount_cents: 9990,
        starts_on: '2026-12-28',
        every_months: 1,
      }),
    )
    expect(rows('finance_entries')).toHaveLength(2)
  })
})

describe('categorias, contas e cartão', () => {
  it('organiza o que está sem categoria, e o mesmo lugar acompanha', async () => {
    const user = userEvent.setup()
    seedMonth()
    addEntry('a1', 'Loja do centro', 5000, '2026-12-05')
    addEntry('a2', 'LOJA DO CENTRO 012', 7000, '2026-12-12')
    open('/financas')
    await user.click(await screen.findByRole('button', { name: /^Sem categoria/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Sem categoria' })
    await user.selectOptions(within(sheet).getByLabelText('Categoria de Loja do centro'), 'Saúde')
    await waitFor(() =>
      expect(rows('finance_entries').filter((e) => e.category_id === 'saude')).toHaveLength(2),
    )
    expect(await within(sheet).findByText('Tudo tem categoria neste mês.')).toBeInTheDocument()
  })

  it('cria a conta que vence todo mês e ela entra na lista', async () => {
    const user = userEvent.setup()
    seedMonth()
    open('/financas?conta=novo')
    const form = await screen.findByRole('dialog', { name: 'Nova conta' })
    await user.click(within(form).getByRole('button', { name: 'Criar conta' }))
    expect(within(form).getByText(/Dê um nome à conta/)).toBeInTheDocument()
    await user.type(within(form).getByLabelText('Nome'), 'Aluguel')
    await user.type(within(form).getByLabelText('Valor'), '1.450')
    await user.click(within(form).getByRole('button', { name: 'Criar conta' }))
    const list = await screen.findByRole('list', { name: 'Para pagar' })
    expect(await within(list).findByText('Aluguel')).toBeInTheDocument()
    await waitFor(() =>
      expect(rows('finance_bills').at(-1)).toMatchObject({ amount_cents: 145_000, kind: 'out' }),
    )
  })

  it('cadastra o cartão e diz em que fatura a compra de hoje cai', async () => {
    const user = userEvent.setup()
    seedMonth()
    open('/financas?cartao=novo')
    const form = await screen.findByRole('dialog', { name: 'Novo cartão' })
    await user.type(within(form).getByLabelText('Nome'), 'Roxo')
    await user.selectOptions(within(form).getByLabelText('A fatura fecha'), 'Dia 16')
    await user.selectOptions(within(form).getByLabelText('E vence'), 'Dia 26')
    expect(
      within(form).getByText('Uma compra de hoje entra na fatura que vence em 26/01.'),
    ).toBeInTheDocument()
    await user.click(within(form).getByRole('button', { name: 'Cadastrar cartão' }))
    await waitFor(() =>
      expect(rows('finance_accounts')[0]).toMatchObject({ kind: 'card', closing_day: 16, due_day: 26 }),
    )
    expect(await screen.findByRole('button', { name: 'Editar Roxo' })).toBeInTheDocument()
  })

  it('cada aviso aparece no lugar dele: no tubo que passou e na conta que venceu', async () => {
    seedMonth()
    addBill('luz', 'Energia', 18_600, '2026-12-15')
    addEntry('m2', 'Mercado grande', 70_000, '2026-12-11', { category_id: 'mercado' })
    open('/financas')
    const tubes = await screen.findByRole('list', { name: 'Gastos por categoria' })
    expect(said(within(tubes).getByRole('button', { name: /^Mercado/ }))).toContain('! Passou R$ 100')
    const bills = screen.getByRole('list', { name: 'Para pagar' })
    expect(said(within(bills).getByRole('button', { name: /^Energia/ }))).toContain('! Venceu dia 15')
    expect(screen.queryByText('Vale olhar')).not.toBeInTheDocument()
  })

  it('a fatura abre com as compras e mostra a do mês certo', async () => {
    seedMonth()
    addCard()
    addEntry('livro', 'Livraria', 10_000, '2026-11-28', { account_id: 'cartao', month: '2026-12-01' })
    addEntry('jogo', 'Jogo', 5_000, '2026-12-18', { account_id: 'cartao', month: '2027-01-01' })
    open('/financas?fatura=cartao_2026-12')
    const sheet = await screen.findByRole('dialog', { name: /[Ff]atura/ })
    expect(within(sheet).getByText('Livraria')).toBeInTheDocument()
    expect(within(sheet).getByRole('heading', { name: 'Sábado, 28 de novembro' })).toBeInTheDocument()
    expect(within(sheet).queryByText('Jogo')).not.toBeInTheDocument()
  })
})

describe('importar extrato', () => {
  async function pick(user: ReturnType<typeof userEvent.setup>, file: File) {
    const sheet = await screen.findByRole('dialog', { name: 'Importar extrato' })
    await user.upload(within(sheet).getByLabelText('Arquivo do extrato'), file)
    return sheet
  }

  it('mostra a prévia, deixa o repetido de fora e grava só o confirmado', async () => {
    const user = userEvent.setup()
    seedMonth()
    const sent: Row[] = []
    h.db.rpc.finance_import = (args) => {
      sent.push(args)
      return (args.p_entries as Row[]).length
    }
    open('/financas?importar=1')
    const sheet = await pick(
      user,
      ofx([
        ['20261210', '-200.00', 'MERCADO DA ESQUINA'],
        ['20261220', '-58.90', 'ZYX SERVICOS'],
        ['20261221', '-119.90', 'NET FIBRA'],
      ]),
    )
    expect(await within(sheet).findByText(/3 lançamentos, de 10 a 21 dez/)).toBeInTheDocument()
    expect(within(sheet).getByRole('checkbox', { name: /MERCADO DA ESQUINA/ })).not.toBeChecked()
    expect(within(sheet).getByText('já lançado em 10 dez como “Mercado da esquina”')).toBeInTheDocument()
    expect(within(sheet).getByLabelText('Para onde vai NET FIBRA')).toHaveDisplayValue('Internet')
    await user.selectOptions(within(sheet).getByLabelText('Para onde vai ZYX SERVICOS'), 'Saúde')
    await user.click(within(sheet).getByRole('button', { name: 'Importar 2' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const account = rows('finance_accounts')[0]
    expect(account).toMatchObject({ kind: 'bank', name: 'Nubank' })
    const entries = sent[0]?.p_entries as Row[]
    expect(entries.map((e) => [e.description, e.bill_id, e.category_id, e.account_id])).toEqual([
      ['NET FIBRA', 'internet', null, account?.id],
      ['ZYX SERVICOS', null, 'saude', account?.id],
    ])
    expect(sent[0]?.p_links).toMatchObject([{ id: 'm1' }])
    expect(screen.getByText('2 lançamentos importados')).toBeInTheDocument()
  })

  it('se falhar, diz que nada foi gravado, e tentar de novo não cria outra conta', async () => {
    const user = userEvent.setup()
    seedMonth()
    let calls = 0
    h.db.rpc.finance_import = () => {
      if (!calls++) throw new Error('caiu')
      return 1
    }
    open('/financas?importar=1')
    const sheet = await pick(user, ofx([['20261220', '-58.90', 'ZYX SERVICOS']]))
    await user.click(await within(sheet).findByRole('button', { name: 'Importar 1' }))
    expect(await within(sheet).findByText(/nenhum lançamento foi gravado/)).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Importar 1' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(calls).toBe(2)
    expect(new Set(rows('finance_accounts').map((a) => a.id)).size).toBe(1)
  })

  describe('direto do banco', () => {
    const conta = {
      id: 'b1',
      kind: 'bank',
      name: 'Conta',
      code: '260',
      institution: null,
      closing_day: null,
      due_day: null,
      updated_at: '2026-12-22T11:46:00Z',
    }
    const cartao = { ...conta, id: 'c1', kind: 'card', name: 'Roxo', closing_day: 16, due_day: 26 }
    const linha = (
      ref: string,
      day: string,
      cents: number,
      description: string,
      bill_id: string | null = null,
    ) => ({
      ...{ ref, day, cents, description, bill_id },
      installment: null,
      installments: null,
    })
    const bank = (accounts: Row[], reply: () => unknown) => {
      h.db.functions.bank = (body) => ((body as Row).action === 'accounts' ? { accounts } : reply())
    }

    it('busca a conta, mostra o período e grava só o confirmado', async () => {
      const user = userEvent.setup()
      seedMonth()
      const sent: Row[] = []
      h.db.rpc.finance_import = (args) => {
        sent.push(args)
        return 1
      }
      bank([conta], () => ({
        lines: [linha('x1', '2026-12-20', -5890, 'ZYX SERVICOS'), linha('x2', '2026-10-05', -700, 'ANTIGA')],
        bills: [],
      }))
      open('/financas?importar=1')
      const sheet = await screen.findByRole('dialog', { name: 'Importar extrato' })
      await user.click(await within(sheet).findByRole('button', { name: 'Buscar Conta Nubank' }))
      expect(
        await within(sheet).findByText(/direto do banco\. Atualizado hoje, às 08:46/),
      ).toBeInTheDocument()
      expect(within(sheet).queryByText('ANTIGA')).not.toBeInTheDocument()
      await user.selectOptions(within(sheet).getByLabelText('Período'), 'Últimos 90 dias')
      expect(within(sheet).getByText('ANTIGA')).toBeInTheDocument()
      await user.click(within(sheet).getByRole('checkbox', { name: /ANTIGA/ }))
      await user.click(within(sheet).getByRole('button', { name: 'Importar 1' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(sent[0]?.p_entries).toMatchObject([{ description: 'ZYX SERVICOS', import_key: 'banco|x1' }])
    })

    it('no cartão, separa por fatura e avisa quando o total não bate', async () => {
      const user = userEvent.setup()
      seedMonth()
      bank([cartao], () => ({
        lines: [
          linha('y1', '2026-12-20', -1000, 'COMPRA ABERTA'),
          linha('y2', '2026-12-02', -4000, 'COMPRA FECHADA', 'f1'),
        ],
        bills: [{ id: 'f1', due: '2026-12-26', total_cents: 9000 }],
      }))
      open('/financas?importar=1')
      const sheet = await screen.findByRole('dialog', { name: 'Importar extrato' })
      await user.click(await within(sheet).findByRole('button', { name: 'Buscar Cartão Nubank' }))
      const origin = await within(sheet).findByLabelText('De onde é')
      expect(within(origin).queryByText('Conta de banco nova')).not.toBeInTheDocument()
      await user.selectOptions(origin, 'Cartão novo')
      expect(within(sheet).getByText('COMPRA ABERTA')).toBeInTheDocument()
      expect(within(sheet).queryByText(/O banco diz que esta fatura/)).not.toBeInTheDocument()
      await user.selectOptions(within(sheet).getByLabelText('Qual fatura'), '2026-12-01')
      expect(within(sheet).getByText('COMPRA FECHADA')).toBeInTheDocument()
      expect(within(sheet).queryByText('COMPRA ABERTA')).not.toBeInTheDocument()
      expect(
        within(sheet).getByText(/fechou em R\$\s90,00, mas o que chegou soma\s+R\$\s40,00/),
      ).toBeInTheDocument()
    })

    it('sem banco ligado, só o arquivo aparece', async () => {
      seedMonth()
      bank([], () => null)
      open('/financas?importar=1')
      const sheet = await screen.findByRole('dialog', { name: 'Importar extrato' })
      await waitFor(() => expect(h.db.calls.some((c) => c.table === 'fn:bank')).toBe(true))
      expect(within(sheet).getByRole('button', { name: 'Escolher arquivo' })).toBeInTheDocument()
      expect(within(sheet).queryByRole('button', { name: /^Buscar/ })).not.toBeInTheDocument()
    })

    it('se a busca falhar, avisa e o arquivo continua disponível', async () => {
      const user = userEvent.setup()
      seedMonth()
      bank([conta], () => {
        throw new Error('caiu')
      })
      open('/financas?importar=1')
      const sheet = await screen.findByRole('dialog', { name: 'Importar extrato' })
      await user.click(await within(sheet).findByRole('button', { name: 'Buscar Conta Nubank' }))
      expect(await within(sheet).findByRole('alert')).toHaveTextContent('Não deu para buscar no banco')
      expect(within(sheet).getByRole('button', { name: 'Escolher arquivo' })).toBeEnabled()
    })
  })

  it('PDF e arquivo estranho explicam o que fazer', async () => {
    const user = userEvent.setup({ applyAccept: false })
    seedMonth()
    open('/financas?importar=1')
    const sheet = await pick(user, new File(['%PDF-1.7'], 'fatura.pdf'))
    expect(await within(sheet).findByText(/exporte em OFX ou em CSV/)).toBeInTheDocument()
  })
})

describe('sem internet', () => {
  it('avisa que nada fica guardado e ainda deixa lançar', async () => {
    const user = userEvent.setup()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    h.db.networkDown = true
    onlineManager.setOnline(false)
    open('/financas')
    expect(await screen.findByRole('heading', { name: 'Nada fica guardado no aparelho' })).toBeInTheDocument()
    const input = await field()
    await user.type(input, 'almoço 34')
    expect(screen.getByText(/Fica na fila e vai quando a conexão voltar/)).toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Lançado')).toBeInTheDocument()
    expect(input).toHaveValue('')
  })

  it('mudar o que já existe pede internet', async () => {
    const user = userEvent.setup()
    seedMonth()
    open('/financas?lancamento=m1')
    const form = await screen.findByRole('dialog', { name: 'Editar lançamento' })
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await user.type(within(form).getByLabelText('Nome'), ' 2')
    await user.click(within(form).getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Precisa de internet para mudar isto')).toBeInTheDocument()
    expect(rows('finance_entries').find((e) => e.id === 'm1')?.description).toBe('Mercado da esquina')
  })
})
