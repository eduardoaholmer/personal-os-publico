import { type ModuleId, MODULES } from '@/components/modules'
import { IconClip, IconSettings } from '@/components/ui'
import { plainText } from '@/features/notes'
import { dayAndMonth, daysBetween, fullDay, localDateKey, localTime } from '@/lib/dates'
import { spanText } from '@/lib/duration'
import { describeFrequency } from '@/lib/frequency'
import { describeRule } from '@/lib/recurrence'
import { sizeText } from '@/lib/size'
import { domainOf } from '@/lib/web-links'

import { type TrashItem, type TrashKind, type TrashRow } from './types'

const DAY = 86_400_000
export const KEEP_DAYS = 30
/** A partir daqui a tela avisa. */
export const SOON = 7

type Item = TrashRow['item']
type Words = { title?: string; snippet?: string; type?: string; returns?: string; stays?: string }
type Clock = { today: string; timeZone: string }
type Kind = {
  module: ModuleId
  type: string
  gone: 'Excluída' | 'Excluído'
  Icon?: TrashItem['Icon']
  words?: (row: TrashRow, clock: Clock) => Words
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
const size = (value: unknown) => (Array.isArray(value) ? value.length : 0)
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`
const sentence = (...parts: (string | false | null | undefined)[]) => {
  const said = parts.filter(Boolean).join(', ')
  return said ? `${said.charAt(0).toLocaleUpperCase('pt-BR')}${said.slice(1)}.` : ''
}
const money = (cents: unknown) =>
  (Number(cents) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
/** "2 de fevereiro", com o ano quando não é este. */
const on = (key: unknown, { today }: Clock) => dayAndMonth(text(key), Number(today.slice(0, 4)))
const dayOf = (iso: unknown, { timeZone }: Clock) => localDateKey(new Date(text(iso)), timeZone)

function eventTime(item: Item, clock: Clock): string {
  const rule = item.recurrence ? describeRule(text(item.recurrence)) : ''
  if (item.all_day) {
    const [from, to] = [text(item.starts_on), text(item.ends_on)]
    return sentence(
      from === to ? `${fullDay(from)}, o dia todo` : `De ${on(from, clock)} a ${on(to, clock)}`,
      rule,
    )
  }
  const [from, to] = [text(item.starts_at), text(item.ends_at)]
  const time = (iso: string) => localTime(new Date(iso), clock.timeZone)
  return sentence(`${fullDay(dayOf(from, clock))}, das ${time(from)} às ${time(to)}`, rule)
}

function billTime(item: Item, clock: Clock): string {
  const months = Number(item.every_months)
  const day = Number(text(item.starts_on).slice(8, 10))
  if (!months) return on(item.starts_on, clock)
  return `${months === 1 ? 'todo mês' : `a cada ${months} meses`}, no dia ${day}`
}

const KINDS: Record<TrashKind, Kind> = {
  tasks: {
    module: 'tasks',
    type: 'Tarefa',
    gone: 'Excluída',
    words: ({ item, extra }, clock) => ({
      snippet:
        text(item.notes) || (item.due_at ? sentence(`Prazo em ${on(dayOf(item.due_at, clock), clock)}`) : ''),
      returns: extra.count
        ? `${extra.count === 1 ? 'Volta' : 'Voltam'} junto ${many(extra.count, 'subtarefa', 'subtarefas')}`
        : '',
    }),
  },
  saved_views: {
    module: 'tasks',
    type: 'Visualização',
    gone: 'Excluída',
    words: () => ({ snippet: 'Um filtro salvo em Tarefas.' }),
  },
  events: {
    module: 'calendar',
    type: 'Evento',
    gone: 'Excluído',
    words: ({ item }, clock) => ({ snippet: eventTime(item, clock) }),
  },
  projects: {
    module: 'projects',
    type: 'Projeto',
    gone: 'Excluído',
    words: ({ item }) => ({ snippet: text(item.description) }),
  },
  project_decisions: {
    module: 'projects',
    type: 'Decisão',
    gone: 'Excluída',
    words: ({ item }) => ({
      title: text(item.question),
      snippet: item.choice
        ? sentence(`Escolha: ${text(item.choice)}`)
        : sentence(
            size(item.options) ? many(size(item.options), 'opção', 'opções') : '',
            'ainda sem escolha',
          ),
    }),
  },
  project_files: {
    module: 'projects',
    type: 'Arquivo',
    gone: 'Excluído',
    Icon: IconClip,
    words: ({ item }) => ({
      snippet: `${sizeText(Number(item.size_bytes))}. Ocupa espaço até sumir de vez.`,
    }),
  },
  milestones: {
    module: 'projects',
    type: 'Marco',
    gone: 'Excluído',
    words: ({ item }, clock) => ({
      snippet: item.due_on ? sentence(`Para ${on(item.due_on, clock)}`) : '',
      stays: 'As tarefas dele ficam no projeto.',
    }),
  },
  notes: {
    module: 'notes',
    type: 'Anotação',
    gone: 'Excluída',
    words: ({ item }) => {
      const said = plainText(text(item.content))
      // Sem título, a primeira linha é o nome.
      const title = text(item.title) || said.slice(0, 80)
      return { title, snippet: text(item.title) ? said : '' }
    },
  },
  note_folders: {
    module: 'notes',
    type: 'Pasta',
    gone: 'Excluída',
    words: ({ extra }) => ({
      returns: extra.count
        ? many(extra.count, 'nota volta para dentro dela', 'notas voltam para dentro dela')
        : '',
      stays: 'As notas ficam no mural.',
    }),
  },
  ideas: {
    module: 'ideas',
    type: 'Ideia',
    gone: 'Excluída',
    words: ({ item }) => ({ snippet: text(item.notes) || text(item.first_step) || text(item.for_whom) }),
  },
  saved_links: {
    module: 'library',
    type: 'Link',
    gone: 'Excluído',
    words: ({ item }) => ({ snippet: text(item.takeaway) || text(item.notes) || domainOf(text(item.url)) }),
  },
  habits: {
    module: 'habits',
    type: 'Hábito',
    gone: 'Excluído',
    words: ({ item, extra }) => ({
      snippet: sentence(describeFrequency(text(item.frequency))),
      returns: extra.count
        ? `${extra.count === 1 ? 'Volta' : 'Voltam'} junto ${many(extra.count, 'dia marcado', 'dias marcados')}`
        : '',
    }),
  },
  goals: {
    module: 'habits',
    type: 'Meta',
    gone: 'Excluída',
    words: ({ item }, clock) => ({ snippet: item.ends_on ? sentence(`Até ${on(item.ends_on, clock)}`) : '' }),
  },
  workouts: {
    module: 'workouts',
    type: 'Ficha',
    gone: 'Excluída',
    words: ({ item }) => ({
      snippet: sentence(text(item.focus), many(size(item.exercises), 'exercício', 'exercícios')),
      stays: 'Os treinos feitos com ela ficam no histórico.',
    }),
  },
  workout_sessions: {
    module: 'workouts',
    type: 'Treino feito',
    gone: 'Excluído',
    words: ({ item }, clock) => ({
      snippet: sentence(
        on(dayOf(item.started_at, clock), clock),
        many(size(item.entries), 'série', 'séries'),
      ),
    }),
  },
  food_dishes: {
    module: 'food',
    type: 'Prato',
    gone: 'Excluído',
    words: ({ item }) => ({
      snippet: sentence(
        many(size(item.items), 'ingrediente', 'ingredientes'),
        `rende ${many(Number(item.servings), 'porção', 'porções')}`,
      ),
      stays: 'As refeições já marcadas ficam.',
    }),
  },
  study_courses: {
    module: 'studies',
    type: 'Curso',
    gone: 'Excluído',
    words: ({ item }) => ({
      snippet: size(item.lessons) ? sentence(many(size(item.lessons), 'aula', 'aulas')) : '',
      stays: 'As horas estudadas ficam no histórico.',
    }),
  },
  study_sessions: {
    module: 'studies',
    type: 'Estudo',
    gone: 'Excluído',
    words: ({ item, extra }, clock) => {
      const end = Date.parse(text(item.finished_at))
      const spent = end - Date.parse(text(item.started_at)) - Number(item.paused_ms ?? 0)
      return {
        title: text(extra.course) || 'Estudo',
        snippet: sentence(
          on(dayOf(item.started_at, clock), clock),
          Number.isFinite(spent) && spanText(Math.max(1, Math.round(spent / 60_000))),
        ),
      }
    },
  },
  workspaces: { module: 'spaces', type: 'Espaço', gone: 'Excluído' },
  finance_accounts: {
    module: 'finance',
    type: 'Conta',
    gone: 'Excluída',
    words: ({ item }) => ({
      type: item.kind === 'card' ? 'Cartão' : 'Conta',
      stays: 'Os lançamentos ficam.',
    }),
  },
  finance_categories: {
    module: 'finance',
    type: 'Categoria',
    gone: 'Excluída',
    words: () => ({ stays: 'Os lançamentos ficam.' }),
  },
  finance_bills: {
    module: 'finance',
    type: 'Conta a pagar',
    gone: 'Excluída',
    words: ({ item }, clock) => ({
      type: item.kind === 'in' ? 'Entrada esperada' : 'Conta a pagar',
      snippet: sentence(money(item.amount_cents), billTime(item, clock)),
      stays: 'Os lançamentos ficam.',
    }),
  },
  finance_entries: {
    module: 'finance',
    type: 'Lançamento',
    gone: 'Excluído',
    words: ({ item, extra }, clock) => ({
      title: text(item.description) || text(extra.category) || 'Lançamento',
      snippet: sentence(money(item.amount_cents), on(item.day, clock)),
    }),
  },
}

export const isTrashKind = (table: string): table is TrashKind => table in KINDS
export const keyOf = (ref: { kind: string; id: string }) => `${ref.kind}:${ref.id}`

/** O item pronto para a tela: o que ele é, o que volta com ele e quanto falta para sumir. */
export function describe(row: TrashRow, now: number, clock: Clock): TrashItem {
  const kind = KINDS[row.kind]
  const words = kind.words?.(row, clock) ?? {}
  const { extra, item } = row
  const parent = text(extra.parent)
  const project = text(extra.project)
  const expires = Date.parse(row.expires_at)
  const said = words.title ?? (text(item.title) || text(item.name))
  const type = words.type ?? kind.type
  return {
    key: keyOf(row),
    row,
    module: kind.module,
    Icon: kind.Icon ?? (row.kind === 'saved_views' ? IconSettings : MODULES[kind.module].Icon),
    type,
    gone: type === 'Cartão' ? 'Excluído' : kind.gone,
    title: said || `${type} sem nome`,
    snippet: words.snippet ?? '',
    place: project || MODULES[kind.module].label,
    returns: [
      parent ? `Volta para a tarefa ${parent}` : project ? `Volta para ${project}` : '',
      words.returns ?? '',
      extra.space_gone ? 'O espaço dele também volta' : '',
    ].filter(Boolean),
    stays: words.stays ?? null,
    deletedOn: dayOf(row.deleted_at, clock),
    left: Math.max(0, daysBetween(clock.today, dayOf(row.expires_at, clock))),
    age: Math.min(1, Math.max(0, 1 - (expires - now) / (KEEP_DAYS * DAY))),
  }
}

/** "some em 12 dias", "some amanhã", "some hoje". */
export const endsText = (left: number): string =>
  left === 0 ? 'some hoje' : left === 1 ? 'some amanhã' : `some em ${left} dias`
