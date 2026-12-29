import { type fakeClient, type FakeDb } from '@/test/fake-supabase'

import { DEMO_USER } from './seed'

type Row = Record<string, unknown>
type Client = ReturnType<typeof fakeClient>

/** Defaults das colunas que o banco preenche e o banco dos testes não conhece. */
const DEFAULTS: Record<string, Row> = {
  workspaces: { color: 'blue', icon: null, position: 0 },
  projects: { status: 'active', position: 0 },
  milestones: { due_on: null, completed_at: null, position: 0 },
  tasks: {
    project_id: null,
    milestone_id: null,
    parent_id: null,
    course_id: null,
    notes: '',
    status: 'todo',
    priority: 'medium',
    due_at: null,
    has_time: false,
    remind_at: null,
    remind_before: null,
    remind_before_2: null,
    recurrence: null,
    calendar: null,
    pull_number: null,
    pull_answered: false,
    position: 0,
    completed_at: null,
  },
  saved_views: { filters: {}, position: 0 },
  note_folders: { position: 0 },
  finance_accounts: { closing_day: null, due_day: null, limit_cents: null, remind_days: null },
  finance_categories: { icon: 'outros', limit_cents: null, position: 0 },
  finance_bills: { kind: 'out', every_months: 1, ends_on: null, remind_days: null },
  finance_entries: {
    account_id: null,
    category_id: null,
    bill_id: null,
    pays_card_id: null,
    installment: null,
    installments: null,
    group_id: null,
    import_id: null,
    import_key: null,
  },
}

/** O mesmo cliente, com o que nasce na tela completo e os arquivos abrindo da memória. */
export function withDefaults(client: Client, db: FakeDb): Client {
  return {
    ...client,
    from: (table) => {
      const query = client.from(table)
      const insert = query.insert.bind(query)
      query.insert = (row) => insert({ user_id: DEMO_USER, ...DEFAULTS[table], ...row })
      return query
    },
    storage: {
      from: (bucket) => ({
        ...client.storage.from(bucket),
        createSignedUrl: async (path) => {
          const found = db.stored.get(`${bucket}/${path}`)
          return found
            ? { data: { signedUrl: URL.createObjectURL(found.body) }, error: null }
            : { data: null, error: { message: 'Object not found' } }
        },
      }),
    },
  }
}
