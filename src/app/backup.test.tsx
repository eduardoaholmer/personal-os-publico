import { type Session } from '@supabase/supabase-js'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { forgetCopy } from '@/features/backup'
import { useWorkspaceFilterStore } from '@/features/workspaces'
import { readZip, writeZip } from '@/lib/zip'
import { addTask, seedCalendar } from '@/test/calendar-fixtures'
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
const NOW = '2026-12-22T12:00:00.000Z'
const MODULES: Record<string, string[]> = {
  tasks: ['tasks'],
  notes: ['notes'],
  files: ['project_files'],
  finance: ['finance_accounts', 'finance_entries'],
}

/** Como a função do banco responde: o que há em cada módulo e o que mudou desde a última cópia. */
function backupStatus({ p_since, p_finance_since, p_files_since }: Row) {
  const count = (module: string) => {
    const since = module === 'finance' ? p_finance_since : module === 'files' ? p_files_since : p_since
    const rows = (MODULES[module] ?? []).flatMap((table) => h.db.tables[table] ?? [])
    const changed = rows.filter((row) => !since || String(row.updated_at) > String(since))
    return { total: rows.length, changed: changed.length }
  }
  const ids = 'tasks calendar projects notes ideas library habits workouts food studies finance files'
  return {
    now: NOW,
    files_bytes: (h.db.tables.project_files ?? []).reduce((sum, row) => sum + Number(row.size_bytes), 0),
    modules: Object.fromEntries(ids.split(' ').map((id) => [id, count(id)])),
  }
}

async function open(path: string, title: string) {
  const app = renderApp(path)
  act(() => h.listener?.('INITIAL_SESSION', { user: { id: 'u1', email: 'ana@exemplo.test' } } as Session))
  await screen.findByRole('heading', { level: 1, name: title }, { timeout: 4000 })
  return app
}
const card = () => screen.findByRole('region', { name: 'Cópia de segurança' })
const closed = (pane: HTMLElement) =>
  waitFor(() => expect(within(pane).getByText('Seu cofre está fechado')).toBeVisible(), { timeout: 4000 })
const memory = () => (h.db.tables.profiles?.[0]?.preferences as Row | undefined)?.backup as Row | undefined

/** Os arquivos que o navegador baixou, na ordem. */
let downloads: { name: string; blob: Blob }[] = []
const blobs = new Map<string, Blob>()

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(NOW))
  localStorage.clear()
  useWorkspaceFilterStore.setState({ filter: 'all' })
  useToastStore.setState({ toasts: [] })
  h.db = createFakeDb()
  seedCalendar(h.db)
  h.db.tables.tasks = []
  h.db.rpc.backup_status = backupStatus
  h.db.rpc.merge_profile_preferences = ({ patch }) => {
    const [profile] = h.db.tables.profiles ?? []
    if (profile) profile.preferences = { ...(profile.preferences as Row), ...(patch as Row) }
    return profile
  }
  downloads = []
  URL.createObjectURL = (blob) => {
    const url = `blob:${blobs.size}`
    blobs.set(url, blob as Blob)
    return url
  }
  URL.revokeObjectURL = () => {}
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    const blob = blobs.get(this.href)
    if (blob) downloads.push({ name: this.download, blob })
  })
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  forgetCopy()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const addMoney = () => {
  h.db.tables.finance_accounts = [{ id: 'c1', name: 'Conta', deleted_at: null, updated_at: '2026-12-01' }]
}

describe('a cópia de segurança em Preferências', () => {
  it('sem cópia, conta tudo; depois de baixar, o cofre fecha e o perfil lembra quando foi', async () => {
    addTask(h.db, { id: 't1', title: 'Pintar a sala' })
    await open('/preferencias#copia', 'Preferências')
    const pane = await card()
    expect(await within(pane).findByText('Você ainda não tem uma cópia')).toBeVisible()
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
    // Sem arquivos nem Finanças, não há o que escolher nem um segundo arquivo.
    expect(within(pane).queryByRole('switch')).toBeNull()

    await userEvent.click(within(pane).getByRole('button', { name: 'Baixar a primeira cópia' }))
    await closed(pane)
    expect(memory()).toMatchObject({ at: NOW })
    await waitFor(() => expect(downloads.map((file) => file.name)).toEqual(['personal-os-2026-12-22.zip']))
    const [data] = (await readZip(downloads[0]?.blob ?? new Blob())).filter(
      (file) => file.path === 'dados.json',
    )
    expect(JSON.parse((await data?.text()) ?? '').tabelas.tasks).toMatchObject([{ title: 'Pintar a sala' }])
    expect(within(pane).getByRole('link', { name: 'Baixar de novo' })).toHaveAttribute(
      'download',
      'personal-os-2026-12-22.zip',
    )
  })

  it('Finanças saem em outro arquivo, com senha se a pessoa quiser', async () => {
    addMoney()
    await open('/preferencias', 'Preferências')
    const pane = await card()
    const password = await within(pane).findByLabelText(/^Senha do arquivo de Finanças/)
    await userEvent.type(password, 'curta')
    await userEvent.click(within(pane).getByRole('button', { name: 'Baixar a primeira cópia' }))
    expect(within(pane).getByText(/pelo menos 8 caracteres/)).toBeVisible()
    expect(downloads).toEqual([])

    await userEvent.type(password, ' e mais longa')
    await userEvent.click(within(pane).getByRole('button', { name: 'Baixar a primeira cópia' }))
    await closed(pane)
    await waitFor(() => expect(downloads).toHaveLength(2), { timeout: 3000 })
    expect(downloads.map((file) => file.name)).toEqual([
      'personal-os-2026-12-22.zip',
      'personal-os-financas-2026-12-22.cofre',
    ])
    expect(await downloads[1]?.blob.text()).not.toContain('Conta')
    // A senha não fica em lugar nenhum.
    expect(JSON.stringify(h.db.tables.profiles)).not.toContain('longa')
  })

  it('sem as Finanças, elas não são lidas nem contam', async () => {
    addMoney()
    await open('/preferencias', 'Preferências')
    const pane = await card()
    await userEvent.click(await within(pane).findByRole('switch', { name: /^Finanças/ }))
    await waitFor(() => expect(memory()).toMatchObject({ finance: false }))
    expect(within(pane).queryByLabelText(/^Senha/)).toBeNull()
    h.db.calls.length = 0
    await userEvent.click(within(pane).getByRole('button', { name: 'Baixar a primeira cópia' }))
    await closed(pane)
    expect(h.db.calls.some((call) => call.table.startsWith('finance_'))).toBe(false)
    expect(memory()).toMatchObject({ finance: false })
    expect(memory()?.finance_at).toBeUndefined()
  })

  it('diz o que mudou desde a última cópia', async () => {
    addTask(h.db, { id: 't1', title: 'Antiga', updated_at: '2026-12-01T00:00:00Z' })
    addTask(h.db, { id: 't2', title: 'Nova', updated_at: '2026-12-21T00:00:00Z' })
    const [profile] = h.db.tables.profiles ?? []
    if (profile) profile.preferences = { backup: { at: '2026-12-10T12:00:00Z' } }
    await open('/preferencias', 'Preferências')
    const pane = await card()
    expect(await within(pane).findByText('Última cópia há 12 dias')).toBeVisible()
    expect(within(pane).getByText(/De 10 de dezembro para cá, 1 item é novo ou mudou/)).toBeVisible()
    expect(within(pane).getByRole('list', { name: 'O que falta copiar' })).toHaveTextContent('Tarefas 1')
  })

  it('se parar no meio, nada é baixado nem marcado como copiado', async () => {
    await open('/preferencias', 'Preferências')
    const pane = await card()
    const button = await within(pane).findByRole('button', { name: 'Baixar a primeira cópia' })
    h.db.failNext.notes = 'caiu'
    await userEvent.click(button)
    expect(await within(pane).findByText(/A última tentativa parou no meio/)).toBeVisible()
    expect(downloads).toEqual([])
    expect(memory()?.at).toBeUndefined()
  })

  it('sem resposta do servidor, oferece tentar de novo', async () => {
    delete h.db.rpc.backup_status
    await open('/preferencias', 'Preferências')
    const pane = await card()
    const retry = await within(pane).findByRole('button', { name: 'Tentar de novo' }, { timeout: 8000 })
    h.db.rpc.backup_status = backupStatus
    await userEvent.click(retry)
    expect(await within(pane).findByText('Você ainda não tem uma cópia')).toBeVisible()
  }, 12_000)
})

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const task = (n: number, title: string, fields: Row = {}) => ({
  id: uuid(n),
  workspace_id: 'w1',
  title,
  status: 'todo',
  deleted_at: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  ...fields,
})
async function copyWith(tabelas: Record<string, Row[]>, name = 'copia.zip') {
  const data = {
    formato: 'personal-os',
    versao: 1,
    parte: 'geral',
    criado_em: '2026-12-10T12:00:00Z',
    tabelas,
  }
  return new File([await writeZip([{ path: 'dados.json', data: JSON.stringify(data) }])], name)
}
const choose = async (file: File) =>
  fireEvent.change(await screen.findByLabelText('Arquivo da cópia'), { target: { files: [file] } })

describe('restaurar de um arquivo', () => {
  it('mostra antes, traz só o que falta e deixa o resto como estava', async () => {
    h.db.tables.tasks = [task(2, 'Mudei no app'), task(9, 'Depois da cópia')]
    await open('/preferencias/restaurar', 'Restaurar')
    await choose(await copyWith({ tasks: [task(1, 'Sumiu'), task(2, 'Como era')] }))
    const pane = await screen.findByRole('region', { name: 'Comparação' }, { timeout: 4000 })
    const tasks = within(pane).getByRole('region', { name: 'Tarefas' })
    expect(tasks).toHaveTextContent('2 no app, falta 1')
    expect(tasks).toHaveTextContent('Voltam: Sumiu')
    expect(tasks).toHaveTextContent('Diferente: Como era')
    expect(h.db.calls.some((call) => call.op === 'upsert')).toBe(false)

    await userEvent.click(within(pane).getByRole('button', { name: 'Trazer 1 item' }))
    await within(pane).findByRole('button', { name: 'Pronto' })
    expect(h.db.tables.tasks.map((row) => row.title)).toEqual(['Mudei no app', 'Depois da cópia', 'Sumiu'])
    expect(tasks).toHaveTextContent('3 no app')
  })

  it('com a versão do arquivo, a do app vai para o histórico', async () => {
    h.db.tables.tasks = [task(2, 'Mudei no app')]
    await open('/preferencias/restaurar', 'Restaurar')
    await choose(await copyWith({ tasks: [task(2, 'Como era')] }))
    const pane = await screen.findByRole('region', { name: 'Comparação' }, { timeout: 4000 })
    expect(pane).toHaveTextContent('Não falta nada no app.')
    expect(within(pane).getByRole('button', { name: 'Nada para trazer' })).toBeDisabled()
    await userEvent.click(within(pane).getByRole('radio', { name: 'A do arquivo' }))
    await userEvent.click(within(pane).getByRole('button', { name: 'Trazer 1 item' }))
    await within(pane).findByRole('button', { name: 'Pronto' })
    expect(h.db.tables.tasks).toMatchObject([{ title: 'Como era' }])
    expect(h.db.tables.activity).toMatchObject([
      {
        entity_type: 'tasks',
        entity_id: uuid(2),
        action: 'restored_over',
        data: { discarded: { title: 'Mudei no app' } },
      },
    ])
  })

  it('se a gravação parar, diz que nada foi apagado e compara de novo', async () => {
    h.db.tables.tasks = []
    await open('/preferencias/restaurar', 'Restaurar')
    await choose(await copyWith({ tasks: [task(1, 'Sumiu')] }))
    const pane = await screen.findByRole('region', { name: 'Comparação' }, { timeout: 4000 })
    h.db.failNext.tasks = 'caiu'
    await userEvent.click(within(pane).getByRole('button', { name: 'Trazer 1 item' }))
    await userEvent.click(await within(pane).findByRole('button', { name: 'Comparar de novo' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Trazer 1 item' }))
    await screen.findByRole('button', { name: 'Pronto' })
    expect(h.db.tables.tasks).toMatchObject([{ title: 'Sumiu' }])
  })

  it('recusa um arquivo que não é uma cópia', async () => {
    await open('/preferencias/restaurar', 'Restaurar')
    await choose(new File(['uma foto'], 'foto.zip'))
    expect(await screen.findByRole('alert')).toHaveTextContent('não é uma cópia do app')
    expect(screen.getByRole('button', { name: 'Escolher arquivo' })).toBeVisible()
  })

  it('o arquivo com senha só abre com a certa', async () => {
    const { lock } = await import('@/features/backup/secret')
    const locked = new File([await lock(await copyWith({ tasks: [] }), 'pão de mel')], 'financas.cofre')
    await open('/preferencias/restaurar', 'Restaurar')
    await choose(locked)
    await userEvent.type(await screen.findByLabelText('Senha do arquivo'), 'outra senha')
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }))
    expect(await screen.findByText(/A senha não abre este arquivo/, {}, { timeout: 4000 })).toBeVisible()
    await userEvent.clear(screen.getByLabelText('Senha do arquivo'))
    await userEvent.type(screen.getByLabelText('Senha do arquivo'), 'pão de mel')
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }))
    expect(await screen.findByRole('region', { name: 'Comparação' }, { timeout: 4000 })).toHaveTextContent(
      'Tudo o que está nesta cópia já está aqui',
    )
  })
})

describe('o aviso na revisão da semana', () => {
  const set = (profile: Row) => Object.assign(h.db.tables.profiles?.[0] ?? {}, profile)

  it('só aparece quando a última cópia passou de 30 dias', async () => {
    set({ preferences: { backup: { at: '2026-11-10T12:00:00Z' } } })
    await open('/revisao', 'Revisão')
    const notice = await screen.findByRole('region', { name: 'Cópia de segurança' }, { timeout: 4000 })
    expect(notice).toHaveTextContent('Sua última cópia tem 42 dias.')
    expect(within(notice).getByRole('link', { name: 'Fazer uma cópia' })).toHaveAttribute(
      'href',
      '/preferencias#copia',
    )
  })

  it('com a cópia em dia, não há aviso', async () => {
    set({ preferences: { backup: { at: '2026-12-01T12:00:00Z' } } })
    await open('/revisao', 'Revisão')
    await screen.findByRole('region', { name: /números|Seis semanas/i }, { timeout: 4000 }).catch(() => null)
    expect(screen.queryByRole('region', { name: 'Cópia de segurança' })).toBeNull()
  })
})
