import { describeFrequency } from '@/lib/frequency'

/** Como cada tipo de item e campo aparece na fila e na escolha de conflito. */

const ENTITY: Record<
  string,
  { one: string; created: string; edited: string; article: 'Esta' | 'Este'; trashed?: string }
> = {
  tasks: { one: 'tarefa', created: 'Tarefa nova', edited: 'Tarefa editada', article: 'Esta' },
  notes: { one: 'anotação', created: 'Nota nova', edited: 'Nota editada', article: 'Esta' },
  note_folders: { one: 'pasta', created: 'Pasta nova', edited: 'Pasta editada', article: 'Esta' },
  projects: { one: 'projeto', created: 'Projeto novo', edited: 'Projeto editado', article: 'Este' },
  milestones: { one: 'marco', created: 'Marco novo', edited: 'Marco editado', article: 'Este' },
  workspaces: { one: 'espaço', created: 'Espaço novo', edited: 'Espaço editado', article: 'Este' },
  saved_views: {
    one: 'visualização',
    created: 'Visualização nova',
    edited: 'Visualização editada',
    article: 'Esta',
  },
  events: { one: 'evento', created: 'Evento novo', edited: 'Evento editado', article: 'Este' },
  workouts: { one: 'ficha', created: 'Ficha nova', edited: 'Ficha editada', article: 'Esta' },
  habits: { one: 'hábito', created: 'Hábito novo', edited: 'Hábito editado', article: 'Este' },
  habit_logs: {
    one: 'registro',
    created: 'Hábito marcado',
    edited: 'Hábito marcado',
    trashed: 'Hábito desmarcado',
    article: 'Este',
  },
  saved_links: {
    one: 'link',
    created: 'Link novo',
    edited: 'Link editado',
    article: 'Este',
    trashed: 'Link apagado',
  },
  ideas: {
    one: 'ideia',
    created: 'Ideia nova',
    edited: 'Ideia editada',
    article: 'Esta',
    trashed: 'Ideia descartada',
  },
  goals: { one: 'meta', created: 'Meta nova', edited: 'Meta editada', article: 'Esta' },
  finance_accounts: {
    one: 'cartão',
    created: 'Cartão novo',
    edited: 'Cartão editado',
    article: 'Este',
    trashed: 'Cartão apagado',
  },
  finance_categories: {
    one: 'categoria',
    created: 'Categoria nova',
    edited: 'Categoria editada',
    article: 'Esta',
    trashed: 'Categoria apagada',
  },
  project_decisions: {
    one: 'decisão',
    created: 'Decisão nova',
    edited: 'Decisão editada',
    article: 'Esta',
    trashed: 'Decisão excluída',
  },
  project_files: {
    one: 'arquivo',
    created: 'Arquivo novo',
    edited: 'Arquivo editado',
    article: 'Este',
    trashed: 'Arquivo excluído',
  },
  finance_bills: {
    one: 'conta',
    created: 'Conta nova',
    edited: 'Conta editada',
    article: 'Esta',
    trashed: 'Conta apagada',
  },
  finance_entries: {
    one: 'lançamento',
    created: 'Lançamento novo',
    edited: 'Lançamento editado',
    article: 'Este',
    trashed: 'Lançamento apagado',
  },
  food_meals: { one: 'refeição', created: 'Refeição nova', edited: 'Refeição editada', article: 'Esta' },
  food_items: {
    one: 'alimento',
    created: 'Alimento novo',
    edited: 'Alimento editado',
    article: 'Este',
    trashed: 'Alimento apagado',
  },
  food_dishes: {
    one: 'prato',
    created: 'Prato novo',
    edited: 'Prato editado',
    article: 'Este',
    trashed: 'Prato apagado',
  },
  food_entries: {
    one: 'refeição do plano',
    created: 'Refeição no plano',
    edited: 'Refeição do plano',
    article: 'Esta',
    trashed: 'Refeição fora do plano',
  },
  food_groceries: {
    one: 'item de compras',
    created: 'Item de compras',
    edited: 'Item de compras',
    article: 'Este',
    trashed: 'Item fora da lista',
  },
  study_courses: { one: 'curso', created: 'Curso novo', edited: 'Curso editado', article: 'Este' },
  study_sessions: {
    one: 'estudo',
    created: 'Estudo novo',
    edited: 'Estudo editado',
    article: 'Este',
    trashed: 'Estudo apagado',
  },
  workout_sessions: { one: 'treino', created: 'Treino novo', edited: 'Treino editado', article: 'Este' },
  profiles: { one: 'perfil', created: 'Perfil', edited: 'Perfil editado', article: 'Este' },
}

const RPC: Record<string, string> = {
  sync_note_links: 'Vínculos de nota',
  trash_delete: 'Excluído de vez',
  save_widget_layout: 'Layout do dashboard',
  merge_profile_preferences: 'Preferências',
}

/** "Tarefa nova", "Nota editada", "Tarefa na lixeira"… */
export function itemMeta(item: { table: string; kind: string; trashed: boolean }): string {
  if (item.kind === 'rpc') return RPC[item.table] ?? 'Alteração'
  const entity = ENTITY[item.table]
  if (!entity) return 'Alteração'
  if (item.trashed) return entity.trashed ?? `${entity.created.split(' ')[0]} na lixeira`
  return item.kind === 'insert' ? entity.created : entity.edited
}

export function conflictTitle(table: string): string {
  const entity = ENTITY[table]
  return entity
    ? `${entity.article} ${entity.one} mudou em dois aparelhos`
    : 'Este item mudou em dois aparelhos'
}

const FIELDS: Record<string, string> = {
  title: 'Título',
  name: 'Nome',
  notes: 'Notas',
  content: 'Conteúdo',
  description: 'Descrição',
  status: 'Status',
  priority: 'Prioridade',
  due_at: 'Prazo',
  due_on: 'Data',
  has_time: 'Horário',
  recurrence: 'Repetição',
  recurrence_until: 'Repetir até',
  recurrence_skip: 'Dias fora da série',
  remind_before: 'Lembrete (minutos antes)',
  remind_before_2: 'Segundo lembrete (minutos antes)',
  workspace_id: 'Espaço',
  project_id: 'Projeto',
  milestone_id: 'Marco',
  folder_id: 'Pasta',
  tags: 'Etiquetas',
  favorite: 'Favorita',
  position: 'Ordem',
  completed_at: 'Conclusão',
  stage: 'Etapa',
  for_whom: 'Para quem é',
  to_find_out: 'O que falta descobrir',
  first_step: 'Primeiro passo',
  url: 'Endereço',
  read_at: 'Lido',
  takeaway: 'O que ficou',
  medium: 'Tipo',
  looked_at: 'Última decisão',
  became_at: 'Quando saiu do papel',
  archived_at: 'Arquivamento',
  deleted_at: 'Lixeira',
  stack: 'Stack',
  wip_limit: 'Limite da coluna',
  links: 'Links',
  color: 'Cor',
  icon: 'Ícone',
  display_name: 'Nome',
  timezone: 'Fuso horário',
  week_start: 'Início da semana',
  all_day: 'Dia inteiro',
  starts_at: 'Início',
  ends_at: 'Fim',
  starts_on: 'Data',
  ends_on: 'Data final',
  location: 'Local',
  calendar: 'Agenda',
  focus: 'Foco',
  exercises: 'Exercícios',
  entries: 'Séries',
  started_at: 'Início',
  finished_at: 'Fim',
  frequency: 'Frequência',
  source: 'Como marcar',
  remind_at: 'Lembrete',
  target: 'Quantas vezes',
  amount_cents: 'Valor',
  limit_cents: 'Limite',
  closing_day: 'Dia em que fecha',
  due_day: 'Dia em que vence',
  every_months: 'Repete (em meses)',
  remind_days: 'Avisar (dias antes)',
  day: 'Dia',
  month: 'Conta no mês',
  category_id: 'Categoria',
  account_id: 'Pago com',
  bill_id: 'Conta',
  pays_card_id: 'Fatura do cartão',
  at_time: 'Horário',
  hidden: 'Escondida',
  portion_g: 'Porção (g)',
  kcal: 'Calorias',
  protein: 'Proteína (g)',
  carbs: 'Carboidrato (g)',
  fat: 'Gordura (g)',
  items: 'Ingredientes',
  servings: 'Rende (porções)',
  prep_minutes: 'Preparo (minutos)',
  freezer: 'Tirar do congelador',
  place: 'Onde',
  dish_id: 'Prato',
  portions: 'Porções',
  eaten_at: 'Marcada em',
  partial: 'Conta incompleta',
  thawed_at: 'Tirado do congelador em',
  section: 'Corredor',
  got: 'Já em casa',
  course_id: 'Curso',
  lesson_id: 'Aula',
  lessons: 'Aulas',
  kind: 'Tipo',
  art: 'Figura',
  paused_at: 'Em pausa desde',
  paused_ms: 'Tempo em pausa',
  completed: 'Aula concluída',
  question: 'Pergunta',
  options: 'Opções',
  choice: 'Escolha',
  reason: 'Porquê',
  decided_at: 'Decidida em',
}

export const fieldLabel = (field: string) => FIELDS[field] ?? field

const VALUES: Record<string, Record<string, string>> = {
  status: {
    todo: 'A fazer',
    doing: 'Em andamento',
    review: 'Em revisão',
    done: 'Feita',
    planning: 'Planejando',
    active: 'Ativo',
    paused: 'Pausado',
  },
  priority: { low: '↓ Baixa', medium: '→ Média', high: '↑ Alta' },
  calendar: { on: 'Na agenda', off: 'Fora da agenda' },
  place: { home: 'Em casa', out: 'Fora', leftover: 'Sobras', skipped: 'Não comi' },
  stage: { captured: 'Capturada', evaluating: 'Em avaliação', planned: 'Planejada' },
  medium: { read: 'Para ler', watch: 'Para ver', listen: 'Para ouvir' },
  source: { manual: 'Eu marco', workouts: 'Pelos treinos' },
  kind: {
    online: 'Curso online',
    live: 'Aulas ao vivo',
    college: 'Faculdade',
    book: 'Livro',
    read: 'Para ler',
    shortcut: 'Atalho',
    other: 'Outro',
  },
  art: { livros: 'Livros', blocos: 'Blocos', fone: 'Fone', banco: 'Banco de dados' },
}

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T/
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/

function clip(text: string, max = 140) {
  const flat = text
    .replace(/[#*_>`[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

/** Um item de lista: o texto ou, em listas de objetos (ingredientes, exercícios, aulas, links), o nome. */
function itemText(item: unknown) {
  const named = item as { name?: unknown; title?: unknown; label?: unknown } | null
  return String(named?.name ?? named?.title ?? named?.label ?? item)
}

/** Valor legível de um campo ("Sex, 25 dez", "↑ Alta", "Pessoal"). */
export function formatValue(
  field: string,
  value: unknown,
  context: { timeZone: string; names?: Record<string, string> },
): string {
  if (value === null || value === undefined || value === '') return 'Vazio'
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não'
  if (Array.isArray(value)) return value.length ? clip(value.map(itemText).join(', ')) : 'Vazio'
  if (typeof value === 'string') {
    const named = VALUES[field]?.[value] ?? context.names?.[value]
    if (named) return named
    if (UUID.test(value)) return 'Outro item'
    if (field === 'frequency') return describeFrequency(value)
    if (ISO_DATE.test(value)) {
      const [y, m, d] = value.split('-').map(Number)
      return dateLabel(new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1, 12)), 'UTC', false)
    }
    if (ISO_TIME.test(value)) return dateLabel(new Date(value), context.timeZone, true)
    return clip(value)
  }
  if (typeof value === 'number')
    return field.endsWith('_cents')
      ? (value / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
      : String(value)
  return clip(JSON.stringify(value))
}

function dateLabel(date: Date, timeZone: string, withTime: boolean) {
  const day = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', timeZone })
    .format(date)
    .replace(/\./g, '')
  const label = day.charAt(0).toUpperCase() + day.slice(1)
  if (!withTime) return label
  const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone }).format(date)
  return time === '00:00' ? label : `${label} · ${time}`
}

/** Hora curta ("14:02") de quando algo aconteceu. */
export function timeOf(iso: string, timeZone: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone }).format(date)
}

/** "agora", "há 3 min", "há 2 h". */
export function agoLabel(from: number, now: number): string {
  const minutes = Math.floor((now - from) / 60_000)
  if (minutes < 1) return 'agora'
  if (minutes < 60) return `há ${minutes} min`
  return `há ${Math.floor(minutes / 60)} h`
}
