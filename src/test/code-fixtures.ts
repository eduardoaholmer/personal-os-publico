/** Linhas de teste do repositório de um projeto, como o servidor as deixa no banco. */
import { type FakeDb } from './fake-supabase'

type Row = Record<string, unknown>

export const commitRow = (sha: string, at: string, title = `Mudança ${sha}`) => ({
  sha,
  title,
  at,
  add: 10,
  del: 2,
})

export const releaseRow = (id: number, state: string, at: string, patch: Row = {}) => ({
  id,
  sha: `s${id}`,
  state,
  at,
  tries: 1,
  log: null,
  commits: [commitRow(`c${id}`, at)],
  ...patch,
})

export const pullRow = (number: number, title: string, at: string, patch: Row = {}) => ({
  number,
  title,
  draft: false,
  conflict: false,
  at,
  commits: 2,
  files: 5,
  checks: [
    { name: 'Tipos', state: 'ok' },
    { name: 'Testes', state: 'ok' },
  ],
  since: at,
  ...patch,
})

/** Liga o projeto "Site novo" a um repositório já lido. */
export function addRepo(db: FakeDb, patch: Row = {}): Row {
  const row = {
    id: 'r1',
    user_id: 'u1',
    project_id: 'p1',
    repo_id: 9,
    node_id: 'R_9',
    full_name: 'ana/site-novo',
    is_private: true,
    branch: 'main',
    site_url: 'https://site.exemplo.test',
    environment: 'Production',
    releases: [],
    ahead: [],
    pulls: [],
    merged: [],
    history: { since: 0, commits: [], releases: [] },
    moved_at: null,
    read_at: '2026-12-23T17:58:00Z',
    lost_at: null,
    reading_at: null,
    read_again: false,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-23T17:58:00Z',
    ...patch,
  }
  ;(db.tables.project_repos ??= []).push(row)
  return row
}
