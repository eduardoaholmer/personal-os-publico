/**
 * Linhas de teste do calendário. Cada arquivo de teste registra o Supabase falso; aqui
 * ficam os dados e a troca para a tela larga.
 */
import { type FakeDb } from './fake-supabase'

type Row = Record<string, unknown>

/** Segunda, 21 dez 2026, 09:00 em São Paulo. */
export const CAL_NOW = new Date('2026-12-21T12:00:00Z')

const STAMP = '2026-12-01T00:00:00Z'
let seq = 0
const nextId = (prefix: string) => `${prefix}${(seq += 1)}`

export function seedCalendar(db: FakeDb) {
  seq = 0
  db.tables.profiles = [
    {
      id: 'u1',
      display_name: 'Ana',
      timezone: 'America/Sao_Paulo',
      week_start: 1,
      preferences: { workspaces_seeded_at: STAMP },
    },
  ]
  const ws = (id: string, name: string, color: string, position: number) => ({
    id,
    user_id: 'u1',
    name,
    color,
    icon: 'star',
    position,
    archived_at: null,
    deleted_at: null,
    created_at: STAMP,
    updated_at: STAMP,
  })
  db.tables.workspaces = [ws('w1', 'Pessoal', 'cyan', 1), ws('w2', 'Trabalho', 'blue', 2)]
  db.tables.tasks = []
  db.tables.events = []
  db.tables.projects = []
  db.tables.milestones = []
  db.tables.saved_views = []
  db.rpc.google_calendar_status = () => ({ connected: false, email: null, status: null })
}

export function addEvent(db: FakeDb, patch: Row): Row {
  const row = {
    id: nextId('e'),
    user_id: 'u1',
    workspace_id: 'w1',
    title: 'Evento',
    all_day: false,
    starts_at: null,
    ends_at: null,
    starts_on: null,
    ends_on: null,
    location: '',
    notes: '',
    deleted_at: null,
    created_at: STAMP,
    updated_at: STAMP,
    ...patch,
  }
  ;(db.tables.events ??= []).push(row)
  return row
}

export function addTask(db: FakeDb, patch: Row): Row {
  const row = {
    id: nextId('t'),
    user_id: 'u1',
    workspace_id: 'w1',
    project_id: null,
    milestone_id: null,
    parent_id: null,
    title: 'Tarefa',
    notes: '',
    status: 'todo',
    priority: 'medium',
    due_at: null,
    has_time: false,
    remind_at: null,
    recurrence: null,
    calendar: null,
    pull_number: null,
    pull_answered: false,
    position: seq,
    completed_at: null,
    deleted_at: null,
    created_at: STAMP,
    updated_at: STAMP,
    ...patch,
  }
  ;(db.tables.tasks ??= []).push(row)
  return row
}

export function addMilestone(db: FakeDb, patch: Row): Row {
  const projects = (db.tables.projects ??= [])
  if (!projects.some((p) => p.id === 'p1'))
    projects.push({
      id: 'p1',
      user_id: 'u1',
      workspace_id: 'w1',
      name: 'Site novo',
      description: '',
      status: 'active',
      stack: [],
      links: [],
      wip_limit: null,
      position: 1,
      archived_at: null,
      deleted_at: null,
      created_at: STAMP,
      updated_at: STAMP,
    })
  const row = {
    id: nextId('m'),
    user_id: 'u1',
    project_id: 'p1',
    name: 'Marco',
    due_on: null,
    completed_at: null,
    position: seq,
    deleted_at: null,
    created_at: STAMP,
    updated_at: STAMP,
    ...patch,
  }
  ;(db.tables.milestones ??= []).push(row)
  return row
}

/** Faz valer toda media query de largura mínima (layout de computador). Devolve como desfazer. */
export function wideScreen(): () => void {
  const original = window.matchMedia
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes('min-width'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
  return () => {
    window.matchMedia = original
  }
}
