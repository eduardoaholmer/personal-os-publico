import { toast } from '@/components/ui'
import { type FakeDb } from '@/test/fake-supabase'

/** O que as funções do banco fazem de verdade, em memória. Só o que a demonstração usa. */
type Row = Record<string, unknown>

const TRASH = [
  'tasks',
  'projects',
  'milestones',
  'project_decisions',
  'project_files',
  'events',
  'notes',
  'note_folders',
  'habits',
  'goals',
  'workouts',
  'workout_sessions',
  'study_courses',
  'ideas',
  'saved_links',
  'food_dishes',
  'finance_accounts',
  'finance_categories',
  'finance_bills',
  'finance_entries',
]
const BACKUP: Record<string, string[]> = {
  tasks: ['tasks'],
  calendar: ['events'],
  projects: ['projects', 'milestones', 'project_decisions'],
  notes: ['notes', 'note_folders'],
  ideas: ['ideas'],
  library: ['saved_links'],
  habits: ['habits', 'habit_logs', 'goals'],
  workouts: ['workouts', 'workout_sessions'],
  food: ['food_meals', 'food_dishes', 'food_entries', 'food_groceries', 'food_items'],
  studies: ['study_courses', 'study_sessions'],
  finance: ['finance_accounts', 'finance_categories', 'finance_bills', 'finance_entries'],
  files: ['project_files'],
}
const OFF = 'Desligado na demonstração'

export function serve(db: FakeDb) {
  const rows = (table: string) => (db.tables[table] ??= [])
  const now = () => new Date().toISOString()

  Object.assign(db.rpc, {
    seed_default_workspaces: () => rows('workspaces'),
    merge_profile_preferences: ({ patch }) => {
      const profile = rows('profiles')[0] as Row
      Object.assign(profile, {
        preferences: { ...(profile.preferences as Row), ...(patch as Row) },
        updated_at: now(),
      })
      return { ...profile }
    },
    save_widget_layout: ({ p_breakpoint, p_widgets }) => {
      const found = rows('widget_layouts').find((row) => row.breakpoint === p_breakpoint)
      if (found) return Object.assign(found, { widgets: p_widgets, updated_at: now() })
      const made = {
        id: crypto.randomUUID(),
        user_id: rows('profiles')[0]?.id,
        breakpoint: p_breakpoint,
        widgets: p_widgets,
        created_at: now(),
        updated_at: now(),
      }
      rows('widget_layouts').push(made)
      return made
    },
    sync_note_links: ({ p_note_id, p_links }) => {
      db.tables.entity_links = [
        ...rows('entity_links').filter((row) => row.source_id !== p_note_id),
        ...(p_links as { type: string; id: string }[]).map((link) => ({
          id: crypto.randomUUID(),
          source_type: 'note',
          source_id: p_note_id,
          target_type: link.type,
          target_id: link.id,
          created_at: now(),
          updated_at: now(),
        })),
      ]
      return null
    },
    trash_items: ({ p_finance }) =>
      TRASH.filter((kind) => kind.startsWith('finance_') === p_finance).flatMap((kind) =>
        rows(kind)
          .filter((row) => row.deleted_at)
          .map((row) => ({
            kind,
            id: row.id,
            workspace_id: row.workspace_id ?? null,
            deleted_at: row.deleted_at,
            expires_at: new Date(Date.parse(String(row.deleted_at)) + 30 * 86_400_000).toISOString(),
            item: { ...row },
            extra: {},
          })),
      ),
    trash_delete: ({ p_items }) => {
      for (const { kind, id } of p_items as { kind: string; id: string }[])
        db.tables[kind] = rows(kind).filter((row) => row.id !== id)
      return null
    },
    backup_status: ({ p_since, p_finance_since, p_files_since }) => ({
      now: now(),
      files_bytes: 0,
      modules: Object.fromEntries(
        Object.entries(BACKUP).map(([module, tables]) => {
          const since = module === 'finance' ? p_finance_since : module === 'files' ? p_files_since : p_since
          const all = tables.flatMap(rows)
          return [
            module,
            {
              total: all.length,
              changed: all.filter((r) => !since || String(r.updated_at) > String(since)).length,
            },
          ]
        }),
      ),
    }),
    finance_start: () => null,
    finance_import: ({ p_import, p_entries }) => {
      const sent = p_entries as Row[]
      for (const entry of sent)
        rows('finance_entries').push({
          id: crypto.randomUUID(),
          user_id: rows('profiles')[0]?.id,
          account_id: null,
          category_id: null,
          bill_id: null,
          pays_card_id: null,
          installment: null,
          installments: null,
          group_id: null,
          import_key: null,
          deleted_at: null,
          created_at: now(),
          updated_at: now(),
          ...entry,
          import_id: p_import,
        })
      return sent.length
    },
    github_status: () => ({ connected: false, account: null, app_url: null }),
    github_unlink: () => null,
    google_calendar_status: () => ({ connected: false, email: null, status: null }),
    push_subscribe: () => null,
    resolve_calendar_conflict: () => true,
    retry_calendar_link: () => null,
  } satisfies FakeDb['rpc'])

  // Google, GitHub, banco e avisos dependem de contas de verdade: aqui só explicam por que não abrem.
  db.functions = new Proxy(
    // Finanças pergunta sozinha pelas contas ligadas: não há nenhuma.
    { bank: () => ({ accounts: [] }) } as FakeDb['functions'],
    {
      get: (known, name: string) =>
        known[name] ??
        (() => {
          // Depois do aviso de erro da própria tela, que mandaria conferir a internet.
          setTimeout(() => toast({ message: OFF, detail: 'Esta conexão só existe no app instalado' }))
          throw new Error(OFF)
        }),
    },
  )
}
