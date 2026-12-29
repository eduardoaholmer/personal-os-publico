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

/** Um link guardado em dezembro. */
function addLink(id: string, title: string, day: number, patch: Record<string, unknown> = {}) {
  const at = `2026-12-${String(day).padStart(2, '0')}T12:00:00Z`
  ;(h.db.tables.saved_links ??= []).push({
    user_id: 'u1',
    workspace_id: 'w1',
    id,
    title,
    url: `https://exemplo.com/${id}`,
    kind: 'read',
    notes: '',
    medium: null,
    takeaway: '',
    read_at: null,
    position: 0,
    deleted_at: null,
    created_at: at,
    updated_at: at,
    ...patch,
  })
}
const saved = (id: string) => h.db.tables.saved_links?.find((l) => l.id === id)

async function open(path = '/biblioteca') {
  const app = renderApp(path)
  act(() => h.listener?.('INITIAL_SESSION', { user: { id: 'u1', email: 'ana@exemplo.test' } } as Session))
  await screen.findByRole('heading', { level: 1 }, { timeout: 4000 })
  return app
}
const region = (name: string) => screen.getByRole('region', { name })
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
})
afterEach(() => {
  restore?.()
  restore = undefined
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const stand = () => region('O que está na banca')
const covers = () =>
  within(screen.getByRole('list', { name: 'Na banca, do mais novo ao mais antigo' }))
    .getAllByRole('button')
    .map((b) => b.textContent)
const hand = () => screen.getByRole('article', { name: 'Link na mão' })
const inHand = () => within(hand()).getByRole('heading', { level: 2 })
const field = () => screen.getByRole('textbox', { name: 'Cole um link para salvar' })
const undo = () => screen.getByRole('button', { name: 'Desfazer' })

describe('vazia', () => {
  it('explica a banca e salva o primeiro link, com o nome e o tipo lidos do endereço', async () => {
    const user = userEvent.setup()
    restore = wideScreen()
    useWorkspaceFilterStore.setState({ filter: 'w2' })
    await open('/biblioteca?novo=1')
    expect(await screen.findByRole('heading', { name: 'Nada na banca em Trabalho' })).toBeInTheDocument()
    await waitFor(() => expect(field()).toHaveFocus())
    await user.keyboard('{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent('! Cole o endereço da página')
    await user.type(field(), 'uma frase{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent('! Isso não parece um endereço.')
    expect(field()).toBeInvalid()

    await user.clear(field())
    await user.type(field(), 'vimeo.com/blog/letras-feitas-a-mao?utm_source=x{Enter}')
    expect(field()).toHaveValue('')
    expect(field()).toHaveFocus()
    // Já vem para a mão, na capa de quem é para ver.
    expect(inHand()).toHaveTextContent('Letras feitas a mao')
    expect(press(hand(), 'Já vi')).toBeInTheDocument()
    expect(screen.getByText('Salvo para ver')).toBeInTheDocument()
    await waitFor(() =>
      expect(h.db.tables.saved_links).toMatchObject([
        {
          title: 'Letras feitas a mao',
          url: 'https://vimeo.com/blog/letras-feitas-a-mao',
          workspace_id: 'w2',
        },
      ]),
    )
    expect(screen.queryByRole('region', { name: 'Estante' })).not.toBeInTheDocument()
  })

  it('cria um atalho, que abre em outra aba sem contar de onde veio', async () => {
    const user = userEvent.setup()
    await open()
    const keys = await screen.findByRole('navigation', { name: 'Atalhos' })
    await user.click(press(keys, 'Novo atalho'))
    const sheet = await screen.findByRole('dialog', { name: 'Novo atalho' })
    await user.type(within(sheet).getByRole('textbox', { name: 'Endereço' }), 'javascript:alert(1)')
    await user.type(within(sheet).getByRole('textbox', { name: 'Nome' }), 'Portal do aluno')
    await user.click(press(sheet, 'Criar atalho'))
    expect(within(sheet).getByText(/Confira o endereço/)).toBeInTheDocument()
    expect(h.db.tables.saved_links ?? []).toEqual([])

    await user.clear(within(sheet).getByRole('textbox', { name: 'Endereço' }))
    await user.type(within(sheet).getByRole('textbox', { name: 'Endereço' }), 'portal.exemplo.edu')
    await user.click(press(sheet, 'Criar atalho'))
    const key = await within(keys).findByRole('link', { name: 'Portal do aluno' })
    expect(key).toHaveAttribute('href', 'https://portal.exemplo.edu/')
    expect(key).toHaveAttribute('target', '_blank')
    expect(key).toHaveAttribute('rel', 'noopener noreferrer')
    await waitFor(() => expect(h.db.tables.saved_links).toMatchObject([{ kind: 'shortcut', position: 1 }]))
  })
})

describe('com links', () => {
  beforeEach(() => {
    addLink('a', 'Cobrar por projeto', 1, { created_at: '2026-10-20T12:00:00Z', workspace_id: 'w2' })
    addLink('b', 'Guia de tipografia', 10, { notes: 'Para o site novo.' })
    addLink('c', 'Pão com três ingredientes', 21, { url: 'https://www.youtube.com/watch?v=c' })
    addLink('d', 'Um texto já lido', 2, { read_at: '2026-12-05T12:00:00Z', takeaway: 'Menos é mais.' })
    addLink('k1', 'Google Agenda', 1, { kind: 'shortcut', position: 1, url: 'https://calendar.google.com/' })
    addLink('k2', 'Portal do aluno', 1, { kind: 'shortcut', position: 2 })
  })

  it('mostra as capas, separa por tipo e traz a sugestão do dia para a mão', async () => {
    const user = userEvent.setup()
    restore = wideScreen()
    await open()
    await screen.findByRole('list', { name: 'Na banca, do mais novo ao mais antigo' })
    expect(covers()).toEqual([
      'Pão com três ingredientes, para ver, Pessoal, youtube.com ontem',
      'Guia de tipografia, para ler, Pessoal, exemplo.com há 12 dias',
      'Cobrar por projeto, para ler, Trabalho, exemplo.com há 2 meses',
    ])
    expect(hand()).toHaveTextContent('Sugestão de hoje')
    const first = inHand().textContent
    const seen = new Set([first])
    await user.click(press(hand(), 'Sortear outro'))
    seen.add(inHand().textContent)
    await user.click(press(hand(), 'Sortear outro'))
    seen.add(inHand().textContent)
    expect(seen.size).toBe(3)
    // Depois do último, a roda recomeça.
    await user.click(press(hand(), 'Sortear outro'))
    expect(inHand()).toHaveTextContent(first as string)

    await user.click(screen.getByRole('button', { name: /^Guia de tipografia/ }))
    expect(screen.getByRole('button', { name: /^Guia de tipografia/, pressed: true })).toBeInTheDocument()
    expect(hand()).toHaveTextContent('Para o site novo.')
    expect(within(hand()).getByRole('link', { name: /^Abrir/ })).toHaveAttribute(
      'href',
      'https://exemplo.com/b',
    )

    const types = screen.getByRole('group', { name: 'Que tipo' })
    expect(
      within(types)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Tudo3', 'Ler2', 'Ver1'])
    await user.click(press(types, /^Ver/))
    expect(covers()).toHaveLength(1)
  })

  it('"Já li" carimba, pergunta o que ficou e põe na estante; "Desfazer" traz de volta', async () => {
    const user = userEvent.setup()
    restore = wideScreen()
    await open('/biblioteca?livro=b')
    await screen.findByRole('article', { name: 'Link na mão' })
    await user.click(press(hand(), 'Já li'))
    // O carimbo já vale, mesmo sem escrever nada.
    await waitFor(() => expect(saved('b')?.read_at).toBe('2026-12-22T12:00:00.000Z'))
    expect(hand()).toHaveTextContent('Lido 22 dez')
    const line = within(hand()).getByRole('textbox', { name: 'O que ficou?' })
    expect(line).toHaveFocus()
    expect(line).toHaveAccessibleDescription('Já está na estante. Esta linha é opcional.')
    await user.keyboard('  Uma família só, com dois pesos. {Enter}')

    expect(screen.getByText('Na estante')).toBeInTheDocument()
    await waitFor(() => expect(saved('b')?.takeaway).toBe('Uma família só, com dois pesos.'))
    const shelf = region('Estante')
    expect(shelf).toHaveTextContent('2 desde dezembro')
    expect(within(shelf).getByText('Uma família só, com dois pesos.')).toBeInTheDocument()
    expect(shelf).toHaveTextContent('Guia de tipografia, exemplo.com, lido em 22 dez')
    // A próxima sugestão já está na mão, com o foco em "Abrir".
    expect(inHand()).not.toHaveTextContent('Guia de tipografia')
    await waitFor(() => expect(within(hand()).getByRole('link', { name: /^Abrir/ })).toHaveFocus())

    await user.click(undo())
    await waitFor(() => expect(saved('b')).toMatchObject({ read_at: null, takeaway: '' }))
    expect(inHand()).toHaveTextContent('Guia de tipografia')
  })

  it('pular não escreve nada, e "Ainda não terminei" desfaz o carimbo', async () => {
    const user = userEvent.setup()
    restore = wideScreen()
    await open('/biblioteca?livro=c')
    await screen.findByRole('article', { name: 'Link na mão' })
    await user.click(press(hand(), 'Já vi'))
    expect(hand()).toHaveTextContent('Visto 22 dez')
    await user.click(press(hand(), 'Ainda não terminei'))
    await waitFor(() => expect(saved('c')?.read_at).toBeNull())
    expect(inHand()).toHaveTextContent('Pão com três ingredientes')

    await user.click(press(hand(), 'Já vi'))
    await user.keyboard('rascunho')
    await user.click(press(hand(), 'Pular'))
    await waitFor(() => expect(saved('c')?.read_at).toBeTruthy())
    expect(saved('c')?.takeaway ?? '').toBe('')
  })

  it('um link guardado no aparelho antes desta versão também pode ser lido', async () => {
    const user = userEvent.setup()
    restore = wideScreen()
    delete (saved('b') as Record<string, unknown>).takeaway
    await open('/biblioteca?livro=b')
    await screen.findByRole('article', { name: 'Link na mão' })
    await user.click(press(hand(), 'Já li'))
    expect(within(hand()).getByRole('textbox', { name: 'O que ficou?' })).toHaveValue('')
    await user.click(press(hand(), 'Pular'))
    await waitFor(() => expect(saved('b')?.read_at).toBeTruthy())
    expect(region('Estante')).not.toHaveTextContent('undefined')
  })

  it('escolher outra capa no meio da frase guarda o que foi escrito', async () => {
    const user = userEvent.setup()
    restore = wideScreen()
    await open('/biblioteca?livro=b')
    await screen.findByRole('article', { name: 'Link na mão' })
    await user.click(press(hand(), 'Já li'))
    await user.keyboard('Metade de uma')
    await user.click(screen.getByRole('button', { name: /^Cobrar por projeto/ }))
    expect(inHand()).toHaveTextContent('Cobrar por projeto')
    await waitFor(() => expect(saved('b')?.takeaway).toBe('Metade de uma'))
  })

  it('no celular a sugestão abre numa folha; "Escrever uma nota" leva o link e a linha', async () => {
    const user = userEvent.setup()
    const { router } = await open()
    await user.click(await screen.findByRole('button', { name: /^Pão com três ingredientes/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Link' })
    expect(within(sheet).getByRole('heading', { level: 2 })).toHaveTextContent('Pão com três ingredientes')
    await user.click(press(sheet, 'Já vi'))
    // Sem abrir o teclado por cima do carimbo.
    expect(hand()).toHaveFocus()
    await user.type(within(sheet).getByRole('textbox', { name: 'O que ficou?' }), 'Só farinha, água e sal.')
    await user.click(press(sheet, 'Escrever uma nota'))
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/anotacoes\/.+/))
    await waitFor(() =>
      expect(h.db.tables.notes?.at(-1)).toMatchObject({
        title: 'Pão com três ingredientes',
        content:
          '[Pão com três ingredientes](https://www.youtube.com/watch?v=c)\n\nSó farinha, água e sal.\n\n',
        workspace_id: 'w1',
      }),
    )
    // A linha também fica no link.
    await waitFor(() => expect(saved('c')?.takeaway).toBe('Só farinha, água e sal.'))
  })

  it('no celular, a sugestão do dia fica no alto e fechar a folha devolve a banca', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(await screen.findByRole('button', { name: /^Sugestão de hoje/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Link' })
    await user.click(press(sheet, 'Tirar'))
    expect(screen.queryByRole('dialog', { name: 'Link' })).not.toBeInTheDocument()
    expect(screen.getByText('Na lixeira por 30 dias')).toBeInTheDocument()
    expect(covers()).toHaveLength(2)
    await user.click(undo())
    await waitFor(() => expect(covers()).toHaveLength(3))
  })

  it('o mesmo endereço não entra duas vezes, e o já lido volta para a banca', async () => {
    const user = userEvent.setup()
    await open()
    await waitFor(() => expect(stand()).toHaveTextContent('3 links na banca'))
    await user.type(field(), 'http://www.exemplo.com/b/{Enter}')
    expect(screen.getByText('Esse link já está na banca')).toBeInTheDocument()
    await user.type(field(), 'https://exemplo.com/d{Enter}')
    expect(screen.getByText('Você já leu esse. Voltou para a banca')).toBeInTheDocument()
    await waitFor(() => expect(saved('d')?.read_at).toBeNull())
    // O que já tinha ficou guardado.
    expect(saved('d')?.takeaway).toBe('Menos é mais.')
    expect(h.db.tables.saved_links).toHaveLength(6)
  })

  it('editar: o tipo muda, volta a sair do endereço, e o link vira atalho', async () => {
    const user = userEvent.setup()
    restore = wideScreen()
    await open('/biblioteca?livro=b')
    await screen.findByRole('article', { name: 'Link na mão' })
    const change = async (type: string) => {
      await user.click(press(hand(), 'Editar'))
      const sheet = await screen.findByRole('dialog', { name: 'Editar o link' })
      await user.selectOptions(within(sheet).getByRole('combobox', { name: 'Tipo' }), type)
      await user.click(press(sheet, 'Salvar'))
    }
    await change('Para ouvir')
    await waitFor(() => expect(saved('b')?.medium).toBe('listen'))
    expect(press(hand(), 'Já ouvi')).toBeInTheDocument()
    await change('Para ler')
    await waitFor(() => expect(saved('b')?.medium).toBeNull())
    await change('Atalho')
    await waitFor(() => expect(saved('b')).toMatchObject({ kind: 'shortcut', position: 3 }))

    const keys = screen.getByRole('navigation', { name: 'Atalhos' })
    const names = () =>
      within(keys)
        .getAllByRole('link')
        .map((k) => k.lastElementChild?.textContent)
    expect(names()).toEqual(['Google Agenda', 'Portal do aluno', 'Guia de tipografia'])
    await user.click(press(keys, 'Editar os atalhos'))
    await user.click(press(keys, 'Editar Guia de tipografia'))
    const again = await screen.findByRole('dialog', { name: 'Editar o atalho' })
    await user.selectOptions(within(again).getByRole('combobox', { name: 'Posição' }), '1 de 3')
    await user.click(press(again, 'Salvar'))
    await user.click(press(keys, 'Pronto os atalhos'))
    expect(names()).toEqual(['Guia de tipografia', 'Google Agenda', 'Portal do aluno'])
  })

  it('com um espaço escolhido, a posição do atalho vale entre os que estão à vista', async () => {
    const user = userEvent.setup()
    // De outro espaço, entre os dois que aparecem.
    addLink('k0', 'Figma', 1, { kind: 'shortcut', position: 1.5, workspace_id: 'w2' })
    useWorkspaceFilterStore.setState({ filter: 'w1' })
    await open('/biblioteca?editar=k1')
    const sheet = await screen.findByRole('dialog', { name: 'Editar o atalho' })
    await user.selectOptions(within(sheet).getByRole('combobox', { name: 'Posição' }), '2 de 2')
    await user.click(press(sheet, 'Salvar'))
    await waitFor(() => expect(saved('k1')?.position).toBe(3))
    expect(
      within(screen.getByRole('navigation', { name: 'Atalhos' }))
        .getAllByRole('link')
        .map((k) => k.lastElementChild?.textContent),
    ).toEqual(['Portal do aluno', 'Google Agenda'])
  })

  it('a estante abre no que ficou, deixa mudar a linha e devolve à banca', async () => {
    const user = userEvent.setup()
    addLink('e', 'Outro já lido', 3, { read_at: '2026-11-20T12:00:00Z' })
    await open()
    const shelf = await screen.findByRole('region', { name: 'Estante' })
    expect(shelf).toHaveTextContent('2 desde novembro')
    expect(press(shelf, 'Um texto já lido, com o que ficou')).toHaveAttribute('aria-pressed', 'true')
    expect(within(shelf).getByText('Menos é mais.')).toBeInTheDocument()

    await user.click(press(shelf, 'Outro já lido'))
    await user.click(press(shelf, 'Escrever o que ficou'))
    const sheet = await screen.findByRole('dialog', { name: 'O que ficou' })
    await user.type(within(sheet).getByRole('textbox', { name: 'O que ficou' }), 'Ler em voz alta.{Enter}')
    await waitFor(() => expect(saved('e')?.takeaway).toBe('Ler em voz alta.'))
    expect(within(shelf).getByText('Ler em voz alta.')).toBeInTheDocument()

    await user.click(press(shelf, 'Pôr na banca de novo'))
    await waitFor(() => expect(saved('e')?.read_at).toBeNull())
    expect(covers()).toHaveLength(4)
    expect(shelf).toHaveTextContent('1 desde dezembro')
  })

  it('no dashboard, a sugestão do dia abre e vai para a estante; os atalhos continuam', async () => {
    const user = userEvent.setup()
    const { router } = await open('/')
    const block = await screen.findByRole('region', { name: 'Para ler' })
    expect(block).toHaveTextContent('mais 2 na banca')
    const title = within(block).getByRole('heading', { level: 3 }).textContent as string
    const link = h.db.tables.saved_links?.find((l) => l.title === title)
    expect(within(block).getByRole('link', { name: /^Abrir/ })).toHaveAttribute('href', link?.url)
    expect(within(region('Atalhos')).getByRole('link', { name: 'Google Agenda' })).toHaveAttribute(
      'href',
      'https://calendar.google.com/',
    )
    await user.click(within(block).getByRole('button', { name: /^Já (li|vi):/ }))
    await waitFor(() => expect(saved(link?.id as string)?.read_at).toBeTruthy())
    await user.click(screen.getByRole('button', { name: 'O que ficou?' }))
    expect(router.state.location.pathname).toBe('/biblioteca')
    const sheet = await screen.findByRole('dialog', { name: 'O que ficou' }, { timeout: 4000 })
    expect(sheet).toHaveTextContent(title)
  })

  it('a busca acha pelo que ficou e leva à estante; o atalho abre direto', async () => {
    const user = userEvent.setup()
    const opened = vi.spyOn(window, 'open').mockReturnValue(null)
    const { router } = await open('/')
    await user.keyboard('{Control>}k{/Control}')
    const palette = screen.getByRole('dialog', { name: 'Command palette' })
    const input = within(palette).getByRole('combobox')
    await user.type(input, 'google ag{Enter}')
    // "Criar tarefa" é a primeira opção: o atalho está logo abaixo.
    expect(opened).not.toHaveBeenCalled()
    await user.keyboard('{Control>}k{/Control}')
    await user.type(within(palette).getByRole('combobox'), 'google ag')
    await user.click(within(palette).getByRole('option', { name: /Google Agenda/ }))
    expect(opened).toHaveBeenCalledWith('https://calendar.google.com/', '_blank', 'noopener,noreferrer')
    expect(router.state.location.pathname).toBe('/')

    await user.keyboard('{Control>}k{/Control}')
    await user.type(within(palette).getByRole('combobox'), 'menos e mais')
    await user.click(within(palette).getByRole('option', { name: /Um texto já lido/ }))
    expect(router.state.location.pathname + router.state.location.search).toBe('/biblioteca?livro=d')
    expect(
      await screen.findByRole('button', { name: /^Um texto já lido/, pressed: true }, { timeout: 4000 }),
    ).toBeInTheDocument()
  })

  it('erro ao carregar explica, tenta de novo e o campo continua ali', async () => {
    const user = userEvent.setup()
    h.db.failNext.saved_links = 'caiu'
    await open()
    expect(await screen.findByText('Não deu para carregar a biblioteca')).toBeInTheDocument()
    expect(field()).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await waitFor(() => expect(covers()).toHaveLength(3))
  })
})

describe('captura', () => {
  const dialog = () => screen.getByRole('dialog', { name: 'Captura rápida' })

  it('colar um endereço muda o tipo para Link; escolher outro tipo vale mais', async () => {
    const user = userEvent.setup()
    await open('/')
    await user.keyboard('c')
    const input = () => within(dialog()).getByRole('textbox')
    await user.click(input())
    await user.paste('https://exemplo.com/guia-de-fontes #trabalho')
    expect(within(dialog()).getByRole('radio', { name: 'Link' })).toBeChecked()
    expect(within(dialog()).getByRole('group', { name: 'O que foi entendido' })).toHaveTextContent(
      'LinkGuia de fontes',
    )
    await user.click(within(dialog()).getByRole('radio', { name: 'Tarefa' }))
    expect(within(dialog()).getByRole('button', { name: /Salvar tarefa/ })).toBeEnabled()
    await user.click(within(dialog()).getByRole('radio', { name: 'Link' }))
    await user.keyboard('{Enter}')
    expect(screen.getByText('Link salvo')).toBeInTheDocument()
    await waitFor(() =>
      expect(h.db.tables.saved_links).toMatchObject([
        { title: 'Guia de fontes', url: 'https://exemplo.com/guia-de-fontes', workspace_id: 'w2' },
      ]),
    )
  })

  it('link repetido avisa em vez de criar outro', async () => {
    const user = userEvent.setup()
    addLink('b', 'Guia de tipografia', 10)
    await open('/tarefas')
    await user.keyboard('c')
    await user.type(within(dialog()).getByRole('textbox'), 'https://exemplo.com/b{Enter}')
    expect(screen.getByText('Esse link já está na banca')).toBeInTheDocument()
    expect(h.db.tables.saved_links).toHaveLength(1)
  })

  it('sem endereço, diz o que falta', async () => {
    const user = userEvent.setup()
    await open('/')
    await user.keyboard('c')
    await user.click(within(dialog()).getByRole('radio', { name: 'Link' }))
    await user.type(within(dialog()).getByRole('textbox'), 'um texto bom')
    expect(dialog()).toHaveTextContent('! Falta o endereço')
    expect(within(dialog()).getByRole('button', { name: /Salvar link/ })).toBeDisabled()
  })

  it('"Compartilhar" do celular abre a captura preenchida, sem salvar sozinho', async () => {
    const user = userEvent.setup()
    const query = new URLSearchParams({ title: 'Como ler melhor', text: 'https://exemplo.com/x' })
    const { router } = await open(`/compartilhar?${query}`)
    expect(router.state.location.pathname + router.state.location.search).toBe('/')
    expect(within(dialog()).getByRole('textbox')).toHaveValue('Como ler melhor https://exemplo.com/x')
    expect(within(dialog()).getByRole('radio', { name: 'Link' })).toBeChecked()
    expect(h.db.tables.saved_links ?? []).toEqual([])
    await user.click(within(dialog()).getByRole('button', { name: /Salvar link/ }))
    await waitFor(() => expect(h.db.tables.saved_links).toMatchObject([{ title: 'Como ler melhor' }]))
    // Abrir de novo começa em branco.
    ;(document.activeElement as HTMLElement).blur()
    await user.keyboard('c')
    expect(within(dialog()).getByRole('textbox')).toHaveValue('')
  })
})
