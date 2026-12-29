import { type Session } from '@supabase/supabase-js'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { useWorkspaceFilterStore } from '@/features/workspaces'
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

/** Uma ideia anotada (e olhada pela última vez) em dezembro. */
function addIdea(id: string, title: string, day: number, patch: Record<string, unknown> = {}) {
  const at = `2026-12-${String(day).padStart(2, '0')}T12:00:00Z`
  ;(h.db.tables.ideas ??= []).push({
    user_id: 'u1',
    workspace_id: 'w1',
    id,
    title,
    notes: '',
    for_whom: '',
    to_find_out: '',
    first_step: '',
    stage: 'captured',
    looked_at: at,
    project_id: null,
    task_id: null,
    became_at: null,
    deleted_at: null,
    created_at: at,
    updated_at: at,
    ...patch,
  })
}
const saved = (id: string) => h.db.tables.ideas?.find((i) => i.id === id)

async function open(path = '/ideias') {
  const app = renderApp(path)
  act(() => h.listener?.('INITIAL_SESSION', { user: { id: 'u1', email: 'ana@exemplo.test' } } as Session))
  await screen.findByRole('heading', { level: 1 }, { timeout: 4000 })
  return app
}
const region = (name: string) => screen.getByRole('region', { name })
const line = () => screen.findByRole('list', { name: 'Ideias, da mais nova para a mais antiga' })
const titles = (list: HTMLElement) =>
  within(list)
    .getAllByRole('button')
    .map((print) => print.textContent?.split(',')[0])
const hand = () => screen.getByRole('article', { name: 'Ideia na mão' })
const undo = () => screen.getByRole('button', { name: 'Desfazer' })
let restore: (() => void) | undefined
const press = (scope: HTMLElement, name: string | RegExp) => within(scope).getByRole('button', { name })

beforeEach(() => {
  // Terça, 22 dez 2026, 9h em São Paulo.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-22T12:00:00Z'))
  localStorage.clear()
  useWorkspaceFilterStore.setState({ filter: 'all' })
  useToastStore.setState({ toasts: [] })
  h.db = createFakeDb()
  seedCalendar(h.db)
  // O varal mede a própria largura.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000)
})
afterEach(() => {
  restore?.()
  restore = undefined
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('varal vazio', () => {
  it('explica como começar e guarda a primeira no espaço escolhido', async () => {
    const user = userEvent.setup()
    useWorkspaceFilterStore.setState({ filter: 'w2' })
    await open('/ideias?nova=1')
    expect(await screen.findByRole('heading', { name: 'Nenhuma ideia em Trabalho' })).toBeInTheDocument()
    const field = screen.getByRole('textbox', { name: 'Anote uma ideia' })
    await waitFor(() => expect(field).toHaveFocus())
    await user.type(field, '  Oficina de   portfólio {Enter}')
    expect(field).toHaveValue('')
    expect(field).toHaveFocus()
    expect(within(await line()).getByRole('button')).toHaveAccessibleName(
      /^Oficina de portfólio ?, Trabalho, capturada, ?hoje$/,
    )
    expect(screen.getByText('Guardada no varal')).toBeInTheDocument()
    await waitFor(() =>
      expect(h.db.tables.ideas).toMatchObject([{ title: 'Oficina de portfólio', workspace_id: 'w2' }]),
    )
    // Só espaços não guardam nada.
    await user.type(field, '   {Enter}')
    expect(h.db.tables.ideas).toHaveLength(1)
  })
})

describe('com ideias', () => {
  beforeEach(() => {
    addIdea('a', 'Horta na varanda', 1)
    addIdea('b', 'Clube de leitura', 5, { workspace_id: 'w2', stage: 'planned' })
    addIdea('c', 'Trocar a bicicleta', 20)
  })

  it('cada resposta fica guardada, muda a etapa e volta com "Desfazer"', async () => {
    const user = userEvent.setup()
    restore = wideScreen()
    await open()
    await line()
    // Sem escolher, a que está parada há mais tempo já vem na mão.
    expect(within(hand()).getByRole('heading', { name: 'Horta na varanda' })).toBeInTheDocument()
    expect(hand()).toHaveTextContent('! Parada há 21 dias. Ainda vale a pena?')
    expect(hand()).toHaveTextContent('As respostas vão junto quando ela virar projeto.')

    await user.type(within(hand()).getByRole('textbox', { name: 'Para quem é?' }), 'A casa toda{Enter}')
    // Continua na mão, mesmo sem estar mais parada, e o cursor já está na próxima pergunta.
    expect(within(hand()).getByRole('heading', { name: 'Horta na varanda' })).toBeInTheDocument()
    expect(within(hand()).getByRole('textbox', { name: 'O que falta descobrir?' })).toHaveFocus()
    expect(hand()).not.toHaveTextContent('Parada há')
    expect(await line()).toHaveTextContent('Horta na varanda, Pessoal, em avaliação')
    await waitFor(() =>
      expect(saved('a')).toMatchObject({
        for_whom: 'A casa toda',
        // A etapa gravada não muda: a que se mostra sai das respostas.
        stage: 'captured',
        looked_at: '2026-12-22T12:00:00.000Z',
      }),
    )

    await user.keyboard('Se bate sol{Enter}')
    await user.keyboard('Medir a varanda{Enter}')
    expect(screen.getByText('Revelada. Já dá para começar')).toBeInTheDocument()
    expect(hand()).toHaveTextContent('✓ Planejada. Já dá para começar.')
    expect(hand()).toHaveTextContent(
      'O projeto já nasce com a descrição, uma dúvida em Decisões e a primeira tarefa.',
    )
    expect(press(hand(), 'Virar projeto')).toHaveFocus()

    await user.click(undo())
    expect(hand()).not.toHaveTextContent('Planejada')
    await waitFor(() => expect(saved('a')).toMatchObject({ to_find_out: 'Se bate sol', first_step: '' }))

    // A resposta reabre para mudar; em branco, some.
    await user.click(press(hand(), /^Para quem é\?/))
    const field = within(hand()).getByRole('textbox', { name: 'Para quem é?' })
    expect(field).toHaveFocus()
    expect(field).toHaveValue('A casa toda')
    await user.clear(field)
    await user.keyboard('{Enter}')
    expect(screen.getByText('Resposta apagada')).toBeInTheDocument()
    await waitFor(() => expect(saved('a')?.for_whom).toBe(''))
  })

  it('o que está sendo escrito espera, mesmo olhando outra foto', async () => {
    const user = userEvent.setup()
    restore = wideScreen()
    await open()
    await line()
    await user.type(within(hand()).getByRole('textbox', { name: 'Para quem é?' }), 'Para os viz')
    await user.click(screen.getByRole('button', { name: /^Trocar a bicicleta/ }))
    expect(within(hand()).getByRole('textbox', { name: 'Para quem é?' })).toHaveValue('')
    expect(screen.getByRole('button', { name: /^Trocar a bicicleta/, pressed: true })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Horta na varanda/ }))
    expect(within(hand()).getByRole('textbox', { name: 'Para quem é?' })).toHaveValue('Para os viz')
  })

  it('anotar outra não tira da mão a que está sendo pensada', async () => {
    const user = userEvent.setup()
    restore = wideScreen()
    await open()
    await line()
    await user.type(screen.getByRole('textbox', { name: 'Anote uma ideia' }), 'Aula de cerâmica{Enter}')
    expect(titles(await line())[0]).toBe('Aula de cerâmica')
    expect(within(hand()).getByRole('heading', { name: 'Horta na varanda' })).toBeInTheDocument()
  })

  it('vira projeto com a descrição, a dúvida e a primeira tarefa; "Desfazer" traz de volta', async () => {
    const user = userEvent.setup()
    restore = wideScreen()
    Object.assign(saved('b') as object, {
      notes: 'Um livro por mês.',
      for_whom: 'Os vizinhos',
      to_find_out: 'Um lugar que caiba dez pessoas',
      first_step: 'Escrever o convite',
    })
    const { router } = await open('/ideias?ideia=b')
    await line()
    await user.click(press(hand(), 'Virar projeto'))
    await waitFor(() => expect(saved('b')?.project_id).toBeTruthy())
    const [project] = h.db.tables.projects ?? []
    expect(project).toMatchObject({
      name: 'Clube de leitura',
      description: 'Para quem é: Os vizinhos\n\nUm livro por mês.',
      workspace_id: 'w2',
    })
    expect(saved('b')).toMatchObject({ project_id: project?.id, task_id: null })
    expect(h.db.tables.project_decisions).toMatchObject([
      { project_id: project?.id, question: 'Um lugar que caiba dez pessoas' },
    ])
    expect(h.db.tables.tasks).toMatchObject([
      { project_id: project?.id, workspace_id: 'w2', title: 'Escrever o convite' },
    ])
    // O projeto chega ao servidor antes de tudo o que aponta para ele.
    const order = h.db.calls.map((c) => `${c.op} ${c.table}`)
    const first = order.indexOf('insert projects')
    for (const later of ['insert project_decisions', 'insert tasks', 'update ideas'])
      expect(order.indexOf(later)).toBeGreaterThan(first)

    const out = await screen.findByRole('region', { name: 'Saíram do papel' })
    expect(within(out).getByRole('link', { name: /Clube de leitura/ })).toHaveTextContent(
      'Projeto, 0 de 1 tarefa',
    )
    expect(titles(await line())).not.toContain('Clube de leitura')

    await user.click(undo())
    await waitFor(() => expect(saved('b')?.project_id).toBeNull())
    expect(saved('b')?.looked_at).toBe('2026-12-05T12:00:00Z')
    expect(h.db.tables.projects?.[0]?.deleted_at).toBeTruthy()
    expect(h.db.tables.tasks?.[0]?.deleted_at).toBeTruthy()
    expect(titles(await line())).toContain('Clube de leitura')
    expect(router.state.location.pathname).toBe('/ideias')
  })

  it('sem respostas, o projeto nasce só com o nome', async () => {
    const user = userEvent.setup()
    restore = wideScreen()
    await open('/ideias?ideia=c')
    await line()
    await user.click(press(hand(), 'Virar projeto'))
    await waitFor(() => expect(saved('c')?.project_id).toBeTruthy())
    expect(h.db.tables.projects).toMatchObject([{ name: 'Trocar a bicicleta', description: '' }])
    expect(h.db.tables.project_decisions ?? []).toHaveLength(0)
    expect(h.db.tables.tasks ?? []).toHaveLength(0)
  })

  it('no celular a foto abre numa folha: editar, virar tarefa com as respostas, e fechar', async () => {
    const user = userEvent.setup()
    Object.assign(saved('c') as object, { first_step: 'Medir o quadro' })
    await open()
    await line()
    // A parada há mais tempo se oferece no alto.
    expect(screen.getByRole('button', { name: /Horta na varanda! Parada há 21 dias/ })).toBeInTheDocument()
    await user.click(within(await line()).getByRole('button', { name: /^Trocar a bicicleta/ }))
    let sheet = await screen.findByRole('dialog', { name: 'Ideia' })
    await user.click(press(sheet, 'Editar'))
    const form = await screen.findByRole('dialog', { name: 'Editar a ideia' })
    const title = within(form).getByRole('textbox', { name: 'A ideia em uma linha' })
    await user.clear(title)
    await user.click(press(form, 'Salvar'))
    expect(within(form).getByText('! Escreva a ideia.')).toBeInTheDocument()
    await user.type(title, 'Trocar a bicicleta por uma elétrica')
    await user.type(within(form).getByRole('textbox', { name: 'Anotações' }), 'Ver usadas.')
    await user.click(press(form, 'Salvar'))

    sheet = await screen.findByRole('dialog', { name: 'Ideia' })
    expect(within(sheet).getByText('Ver usadas.')).toBeInTheDocument()
    await user.click(press(sheet, 'Virar tarefa'))
    await waitFor(() => expect(saved('c')?.task_id).toBeTruthy())
    expect(h.db.tables.tasks).toMatchObject([
      {
        title: 'Trocar a bicicleta por uma elétrica',
        notes: 'Ver usadas.\n\nQual é o primeiro passo? Medir o quadro',
        workspace_id: 'w1',
      },
    ])
    expect(screen.queryByRole('dialog', { name: 'Ideia' })).not.toBeInTheDocument()
  })

  it('ficar para depois tira das paradas por 14 dias; descartar vai para a lixeira', async () => {
    const user = userEvent.setup()
    restore = wideScreen()
    await open()
    await line()
    await user.click(press(hand(), 'Deixar para depois'))
    expect(screen.getByText('Volta a perguntar em 14 dias')).toBeInTheDocument()
    expect(within(hand()).getByRole('heading', { name: 'Clube de leitura' })).toBeInTheDocument()
    await waitFor(() => expect(saved('a')?.looked_at).toBe('2026-12-22T12:00:00.000Z'))

    await user.click(press(hand(), 'Descartar'))
    await waitFor(() => expect(saved('b')?.deleted_at).toBeTruthy())
    expect(titles(await line())).not.toContain('Clube de leitura')
    await user.click(undo())
    await waitFor(() => expect(saved('b')?.deleted_at).toBeNull())
  })

  it('os filtros separam por etapa; o projeto apagado devolve a ideia', async () => {
    const user = userEvent.setup()
    addIdea('d', 'Newsletter', 10, { project_id: 'p9', became_at: '2026-12-11T12:00:00Z' })
    await open()
    await line()
    const filters = screen.getByRole('group', { name: 'Quais ideias' })
    expect(
      within(filters)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Todas3', 'Capturadas2', 'Planejadas1', 'Paradas2'])
    await user.click(press(filters, /Planejadas/))
    expect(titles(await line())).toEqual(['Clube de leitura'])

    const out = region('Saíram do papel')
    expect(out).toHaveTextContent('O projeto foi apagado')
    await user.click(press(out, 'Voltar ao varal: Newsletter'))
    await waitFor(() => expect(saved('d')).toMatchObject({ project_id: null, became_at: null }))
    await user.click(press(filters, /Todas/))
    expect(titles(await line())).toContain('Newsletter')
  })

  it('o varal comprido mostra um pedaço, e "Ver mais" leva o foco à primeira nova', async () => {
    const user = userEvent.setup()
    for (let i = 0; i < 8; i += 1) addIdea(`n${i}`, `Nova ${i}`, 21, { id: `n${i}` })
    await open()
    expect(titles(await line())).toHaveLength(8)
    await user.click(screen.getByRole('button', { name: 'Ver mais 3' }))
    expect(titles(await line())).toHaveLength(11)
    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(screen.getByRole('list', { name: /^Ideias/ })).getAllByRole('button')[8],
      ),
    )
  })

  it('a busca encontra pelas respostas e o dashboard mostra as últimas com o campo', async () => {
    const user = userEvent.setup()
    Object.assign(saved('b') as object, { for_whom: 'Os vizinhos' })
    const { router } = await open('/')
    const block = await screen.findByRole('region', { name: 'Ideias recentes' })
    expect(
      within(block)
        .getAllByRole('listitem')
        .map((i) => i.textContent),
    ).toEqual([
      'Trocar a bicicletaCapturada, há 2 dias',
      'Clube de leituraPlanejada, há 17 dias',
      'Horta na varandaCapturada, há 21 dias',
    ])
    expect(block).toHaveTextContent('2 para decidir')
    await user.type(
      within(block).getByRole('textbox', { name: 'Anote uma ideia' }),
      'Aula de cerâmica{Enter}',
    )
    expect(await within(block).findByText('Aula de cerâmica')).toBeInTheDocument()

    ;(document.activeElement as HTMLElement).blur()
    await user.keyboard('{Control>}k{/Control}')
    const palette = screen.getByRole('dialog', { name: 'Command palette' })
    await user.type(within(palette).getByRole('combobox'), 'ideia vizinhos')
    await user.click(await within(palette).findByRole('option', { name: /Clube de leitura/ }))
    expect(router.state.location.pathname + router.state.location.search).toBe('/ideias?ideia=b')
    expect(await screen.findByRole('dialog', { name: 'Ideia' }, { timeout: 4000 })).toBeInTheDocument()
  })

  it('a captura rápida guarda na etapa Capturada, sem ler datas', async () => {
    const user = userEvent.setup()
    await open('/')
    await user.keyboard('c')
    const dialog = screen.getByRole('dialog', { name: 'Captura rápida' })
    await user.click(within(dialog).getByRole('radio', { name: 'Ideia' }))
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Qual é a ideia?' }),
      'Sexta sem telas #trabalho{Enter}',
    )
    expect(screen.getByText('Ideia guardada')).toBeInTheDocument()
    await waitFor(() => expect(h.db.tables.ideas).toHaveLength(4))
    expect(h.db.tables.ideas?.at(-1)).toMatchObject({ title: 'Sexta sem telas', workspace_id: 'w2' })
  })

  it('erro ao carregar explica, tenta de novo e a câmera continua guardando', async () => {
    const user = userEvent.setup()
    h.db.failNext.ideas = 'caiu'
    await open()
    expect(await screen.findByText('Não deu para carregar as ideias')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Anote uma ideia' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(titles(await line())).toHaveLength(3)
  })
})
