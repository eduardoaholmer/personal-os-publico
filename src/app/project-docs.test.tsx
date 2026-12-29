import { type Session } from '@supabase/supabase-js'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { useWorkspaceFilterStore } from '@/features/workspaces'
import { addMilestone, seedCalendar, wideScreen } from '@/test/calendar-fixtures'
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

/** Quarta, 23 dez 2026, 15:00 em São Paulo. */
const NOW = new Date('2026-12-23T18:00:00Z')
const noon = (day: string) => `2026-12-${day}T15:00:00.000Z`
const P1 = 'a0000000-0000-4000-8000-000000000001'
type Row = Record<string, unknown>

let restore = () => {}

function addNote(id: string, patch: Row) {
  ;(h.db.tables.notes ??= []).push({
    id,
    user_id: 'u1',
    workspace_id: 'w1',
    folder_id: null,
    title: '',
    content: '',
    pinned: false,
    tags: [],
    source_url: null,
    deleted_at: null,
    created_at: noon('10'),
    updated_at: noon('10'),
    ...patch,
  })
}
function addFile(id: string, patch: Row = {}) {
  ;(h.db.tables.project_files ??= []).push({
    id,
    user_id: 'u1',
    project_id: P1,
    name: `${id}.pdf`,
    mime: 'application/pdf',
    size_bytes: 1_200_000,
    deleted_at: null,
    created_at: noon('20'),
    updated_at: noon('20'),
    ...patch,
  })
  h.db.stored.set(`project-files/u1/${id}`, { body: new Blob(['x']), created_at: noon('01') })
}
const first = (table: string) => h.db.tables[table]?.[0] ?? {}
const project = () => first('projects')
const files = () => h.db.tables.project_files ?? []

async function open() {
  const app = renderApp(`/projetos/${P1}?ver=documentos`)
  act(() => h.listener?.('INITIAL_SESSION', { user: { id: 'u1', email: 'ana@exemplo.test' } } as Session))
  await screen.findByRole('heading', { level: 1, name: 'Site novo' }, { timeout: 4000 })
  return app
}
const pocket = (name: string) => screen.findByRole('region', { name })
const pick = (list: File[]) =>
  fireEvent.change(screen.getByLabelText('Escolher arquivos'), { target: { files: list } })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  restore = wideScreen()
  h.db = createFakeDb()
  seedCalendar(h.db)
  addMilestone(h.db, { project_id: P1, name: 'No ar', due_on: '2026-12-28' })
  Object.assign(project(), { id: P1, links: [] })
  for (const table of ['notes', 'note_folders', 'entity_links', 'project_decisions', 'project_files'])
    h.db.tables[table] = []
  h.db.rpc.sync_note_links = () => null
  localStorage.clear()
  useToastStore.setState({ toasts: [] })
  useWorkspaceFilterStore.setState({ filter: 'all' })
})
afterEach(() => {
  restore()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('notas', () => {
  it('as que citam o projeto aparecem sozinhas; tirar daqui só tira a ligação', async () => {
    addNote('n1', {
      title: 'Conversa',
      content: `[Site novo](projeto:${P1})\n\nEla quer calma.`,
      updated_at: noon('21'),
    })
    addNote('n2', { title: 'Outra coisa', content: 'Sem ligação.' })
    await open()
    const notes = await pocket('Notas')
    // O marcador da própria tela não entra no trecho.
    expect(await within(notes).findByText('Ela quer calma.')).toBeInTheDocument()
    expect(within(notes).queryByText('Outra coisa')).not.toBeInTheDocument()
    expect(within(notes).getByRole('link', { name: 'Abrir nota: Conversa' })).toHaveAttribute(
      'href',
      '/anotacoes/n1',
    )
    await userEvent.click(within(notes).getByRole('button', { name: 'Tirar daqui: Conversa' }))
    await waitFor(() => expect(first('notes').content).toBe('Ela quer calma.'))
    expect(within(notes).getByText(/aparecem aqui sozinhas/)).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Desfazer' }))
    expect(await within(notes).findByText('Ela quer calma.')).toBeInTheDocument()
  })

  it('a nota nova nasce ligada e, sem nada escrito, não fica', async () => {
    const { router } = await open()
    await userEvent.click(within(await pocket('Notas')).getByRole('button', { name: 'Nota' }))
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/anotacoes\//))
    await waitFor(() => expect(h.db.tables.notes?.[0]?.content).toBe(`[Site novo](projeto:${P1})\n\n`))
    await screen.findByRole('textbox', { name: /título/i }, { timeout: 4000 })
    await act(() => router.navigate(`/projetos/${P1}?ver=documentos`))
    await waitFor(() => expect((h.db.tables.notes ?? []).filter((note) => !note.deleted_at)).toHaveLength(0))
  })
})

describe('arquivos', () => {
  it('envia, mostra na frente com o tamanho e abre por um endereço que vence', async () => {
    addFile('contrato', { name: 'Contrato.pdf' })
    await open()
    const own = await pocket('Arquivos')
    expect(await within(own).findByText('1,2 MB de 1 GB')).toBeInTheDocument()
    pick([new File(['olá'], 'Paleta.pdf', { type: 'application/pdf' })])
    expect(await within(own).findByRole('button', { name: /Paleta\.pdf hoje/ })).toBeInTheDocument()
    await waitFor(() => expect(files()).toHaveLength(2))
    const id = files()[1]?.id as string
    expect(h.db.stored.has(`project-files/u1/${id}`)).toBe(true)
    const link = await within(own).findByRole('link', { name: 'Abrir arquivo: Paleta.pdf' })
    expect(link).toHaveAttribute('href', `https://arquivos.test/u1/${id}?vence=600`)
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('o que pode trazer código baixa em vez de abrir, com o nome certo', async () => {
    addFile('pagina', { name: 'Página nova.html', mime: 'text/html' })
    await open()
    const link = await within(await pocket('Arquivos')).findByRole('link', { name: /Baixar arquivo/ })
    expect(new URL(String(link.getAttribute('href'))).searchParams.get('download')).toBe('Página nova.html')
  })

  it('grande demais fica de fora, com o motivo; o resto entra', async () => {
    await open()
    await pocket('Arquivos')
    const big = new File(['x'], 'video.mov')
    Object.defineProperty(big, 'size', { value: 60_000_000 })
    pick([big, new File(['x'], 'nota.txt', { type: 'text/plain' })])
    await screen.findByText('video.mov passa de 50 MB. Guarde o link dele')
    // Quando o outro termina de subir, o aviso do que ficou de fora continua à vista.
    await screen.findByText(/nota\.txt guardado/)
    expect(screen.getByText('video.mov passa de 50 MB. Guarde o link dele')).toBeInTheDocument()
    expect(files().map((file) => file.name)).toEqual(['nota.txt'])
  })

  it('se o envio falhar, nada aparece na lista e dá para tentar de novo', async () => {
    await open()
    await pocket('Arquivos')
    h.db.failNext['storage:project-files'] = 'new row violates row-level security policy'
    pick([new File(['x'], 'Paleta.pdf', { type: 'application/pdf' })])
    expect(await screen.findByText('Não deu para enviar')).toBeInTheDocument()
    expect(files()).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await waitFor(() => expect(files()).toHaveLength(1))
  })

  it('excluir tem volta; o que está na lixeira fica inteiro, e só a sobra sai do servidor', async () => {
    addFile('contrato', { name: 'Contrato.pdf' })
    addFile('antigo', { deleted_at: noon('01'), size_bytes: 5_000_000 })
    // Enviado há dias, sem registro: o app fechou no meio.
    h.db.stored.set('project-files/u1/sobra', { body: new Blob(['x']), created_at: noon('02') })
    await open()
    const own = await pocket('Arquivos')
    await waitFor(() =>
      expect([...h.db.stored.keys()].sort()).toEqual([
        'project-files/u1/antigo',
        'project-files/u1/contrato',
      ]),
    )
    expect(within(own).getByText(/5 MB na lixeira/)).toBeInTheDocument()
    await userEvent.click(await within(own).findByRole('button', { name: 'Excluir: Contrato.pdf' }))
    await waitFor(() => expect(files()[0]?.deleted_at).toBeTruthy())
    expect(h.db.stored.has('project-files/u1/contrato')).toBe(true)
    await userEvent.click(await screen.findByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(files()[0]?.deleted_at).toBeNull())
  })
})

describe('links', () => {
  it('cola o endereço, recusa o que não é e o repetido, e excluir tem volta', async () => {
    const user = userEvent.setup()
    project().links = [{ label: 'Repositório', url: 'https://exemplo.com/repo' }]
    await open()
    const links = await pocket('Links')
    await user.click(within(links).getByRole('button', { name: 'Link' }))
    const field = within(links).getByRole('textbox', { name: 'Endereço do link' })
    expect(field).toHaveFocus()
    await user.type(field, 'javascript:alert(1){Enter}')
    expect(within(links).getByRole('alert')).toHaveTextContent('! Não achei um endereço nesse texto')
    await user.clear(field)
    await user.type(field, 'https://exemplo.com/repo/{Enter}')
    expect(within(links).getByRole('alert')).toHaveTextContent('! Esse link já está aqui')
    await user.clear(field)
    await user.type(field, 'https://ana:segredo@prototipo.exemplo.com/site{Enter}')
    await waitFor(() => expect(project().links).toHaveLength(2))
    // A senha que veio no endereço não é guardada.
    expect(JSON.stringify(project().links)).not.toContain('segredo')
    const open2 = await within(links).findByRole('link', { name: /Abrir link/ })
    expect(open2).toHaveAttribute('href', 'https://prototipo.exemplo.com/site')
    expect(open2).toHaveAttribute('rel', 'noopener noreferrer')

    await user.click(within(links).getByRole('button', { name: /^Excluir/ }))
    await waitFor(() => expect(project().links).toHaveLength(1))
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(project().links).toHaveLength(2))
  })
})

it('se não carregar, o aviso fica só na aba', async () => {
  h.db.failNext.notes = 'permission denied'
  await open()
  expect(await screen.findByText('Não deu para carregar os documentos')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
  expect(await pocket('Arquivos')).toBeInTheDocument()
})
