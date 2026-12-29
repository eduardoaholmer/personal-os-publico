import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import {
  IconCalendar,
  IconDashboard,
  IconFork,
  IconHabit,
  IconIdea,
  IconLibrary,
  IconLink,
  IconNote,
  IconPlus,
  IconProjects,
  IconReview,
  IconSearch,
  IconSettings,
  IconStar,
  IconStudy,
  IconTasks,
  IconTrash,
  IconWallet,
  IconWorkout,
  Kbd,
  Skeleton,
} from '@/components/ui'
import { dayToOpen, useEvents } from '@/features/calendar'
import { useCaptureStore, useCaptureTask } from '@/features/capture'
import { plainText, useNotes } from '@/features/notes'
import { useTimeZone } from '@/features/profile'
import { projectProgress, useMilestones, useProjects } from '@/features/projects'
import { dueLabel, isLate, useTasks } from '@/features/tasks'
import { useHabits } from '@/features/habits'
import { stageText, useIdeas } from '@/features/ideas'
import { domainOf, MEDIA, mediumIn, readLink, useLibraryActions, useSavedLinks } from '@/features/library'
import { doneCount, lessonsOf, useCourses } from '@/features/studies'
import { useWorkouts } from '@/features/workouts'
import { colorOf, useActiveWorkspaces, useWorkspaceFilter, WorkspaceDot } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { localDateKey, localTime, relativeDayLabel } from '@/lib/dates'
import { describeFrequency } from '@/lib/frequency'
import { normalize } from '@/lib/parse-capture'

import { pushRecent, readRecent, usePaletteStore } from '../store'

type Kind =
  'acao' | 'nav' | 'tarefa' | 'evento' | 'projeto' | 'nota' | 'ideia' | 'link' | 'habito' | 'treino' | 'curso'
type Scope = 'all' | Kind

type Item = {
  id: string
  kind: Kind
  label: string
  sub: string
  keys?: string[]
  tag?: string
  icon: ReactNode
  /** Classe do ícone (cor do espaço ou do tipo). */
  tone: string
  keywords?: string
  run: () => void
}

const SCOPES: Array<[Scope, string]> = [
  ['all', 'Tudo'],
  ['acao', 'Ações'],
  ['nav', 'Navegar'],
  ['tarefa', 'Tarefas'],
  ['evento', 'Eventos'],
  ['projeto', 'Projetos'],
  ['nota', 'Notas'],
  ['ideia', 'Ideias'],
  ['link', 'Links'],
  ['habito', 'Hábitos'],
  ['treino', 'Treinos'],
  ['curso', 'Cursos'],
]
const GROUP_TITLES: Record<Kind, string> = {
  acao: 'Ações',
  nav: 'Ir para',
  tarefa: 'Tarefas',
  evento: 'Eventos',
  projeto: 'Projetos',
  nota: 'Notas',
  ideia: 'Ideias',
  link: 'Links e atalhos',
  habito: 'Hábitos',
  treino: 'Treinos',
  curso: 'Cursos',
}

/** Os que podem ter centenas: a busca mostra os primeiros. */
const LONG_LISTS = new Set<Kind>(['tarefa', 'nota', 'evento', 'ideia', 'link'])

/** Cada palavra da busca precisa aparecer, em qualquer ordem e sem acento. */
function matchesAll(text: string, query: string) {
  const hay = normalize(text)
  return query.split(/\s+/).every((word) => hay.includes(word))
}

/** Command palette ⌘K: navegação, ações e busca sem acento no que existe em cada módulo, menos Finanças. */
export function CommandPalette() {
  const open = usePaletteStore((s) => s.open)
  const close = usePaletteStore((s) => s.close)
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      // O <dialog> foca o primeiro controle (Fechar); a captura começa no campo.
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Esc já fecha o <dialog>; o clique no fundo é só um atalho de ponteiro
    <dialog
      ref={ref}
      aria-label="Command palette"
      onClose={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none flex-col items-center bg-transparent px-3 pt-3 text-fg-1 backdrop:bg-bg/60 open:flex md:px-4 md:pt-24"
    >
      {open ? <Palette onClose={close} /> : null}
    </dialog>
  )
}

function Palette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const openCapture = useCaptureStore((s) => s.openCapture)
  const capture = useCaptureTask()
  const timeZone = useTimeZone()
  const tasks = useTasks()
  const projects = useProjects()
  const notes = useNotes()
  const events = useEvents()
  const ideas = useIdeas()
  const links = useSavedLinks()
  const library = useLibraryActions()
  const habits = useHabits()
  const workouts = useWorkouts()
  const courses = useCourses()
  const milestones = useMilestones()
  const { active } = useActiveWorkspaces()
  const { workspace: filtered, matches } = useWorkspaceFilter()
  const sources = [tasks, events, projects, notes, workouts]
  const failedSources = sources.filter((q) => q.isError && !q.data)
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<Scope>('all')
  const [selected, setSelected] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [recent] = useState(readRecent)

  const now = useMemo(() => new Date(), [])
  const today = localDateKey(now, timeZone)

  function go(to: string) {
    onClose()
    void navigate(to)
  }

  const actions: Item[] = [
    {
      id: 'acao:nova-tarefa',
      kind: 'acao',
      label: 'Nova tarefa',
      sub: 'Abre a captura rápida',
      keys: ['C'],
      icon: <IconTasks size={18} />,
      tone: 'text-link',
      keywords: 'criar adicionar capturar todo',
      run: () => {
        onClose()
        openCapture()
      },
    },
    {
      id: 'acao:novo-espaco',
      kind: 'acao',
      label: 'Novo espaço',
      sub: 'Nome, cor e ícone',
      icon: <IconPlus size={18} />,
      tone: 'text-violet',
      keywords: 'criar workspace area',
      run: () => go('/espacos?novo=1'),
    },
    {
      id: 'acao:novo-projeto',
      kind: 'acao',
      label: 'Novo projeto',
      sub: 'Tarefas, marcos e Kanban',
      icon: <IconPlus size={18} />,
      tone: 'text-accent',
      keywords: 'criar projeto kanban',
      run: () => go('/projetos?novo=1'),
    },
    {
      id: 'acao:nova-ideia',
      kind: 'acao',
      label: 'Nova ideia',
      sub: 'Uma linha basta',
      icon: <IconIdea size={18} />,
      tone: 'text-accent',
      keywords: 'criar anotar pensar inspiracao',
      run: () => go('/ideias?nova=1'),
    },
    {
      id: 'acao:salvar-link',
      kind: 'acao',
      label: 'Salvar link',
      sub: 'Para ler depois',
      icon: <IconLink size={18} />,
      tone: 'text-accent',
      keywords: 'biblioteca ler artigo endereco site guardar favorito',
      run: () => go('/biblioteca?novo=1'),
    },
    {
      id: 'acao:novo-atalho',
      kind: 'acao',
      label: 'Novo atalho',
      sub: 'Um site de todo dia',
      icon: <IconLink size={18} />,
      tone: 'text-accent',
      keywords: 'biblioteca criar site favorito endereco',
      run: () => go('/biblioteca?editar=atalho'),
    },
    {
      id: 'acao:novo-evento',
      kind: 'acao',
      label: 'Novo evento',
      sub: 'Na sua agenda',
      icon: <IconCalendar size={18} />,
      tone: 'text-accent',
      keywords: 'criar calendario compromisso reuniao marcar',
      run: () => go('/agenda?novo=1'),
    },
    {
      id: 'acao:novo-habito',
      kind: 'acao',
      label: 'Novo hábito',
      sub: 'Todo dia, dias escolhidos ou por semana',
      icon: <IconPlus size={18} />,
      tone: 'text-accent',
      keywords: 'criar rotina sequencia',
      run: () => go('/habitos?editar=novo'),
    },
    {
      id: 'acao:novo-curso',
      kind: 'acao',
      label: 'Novo curso',
      sub: 'Cole a lista de aulas de uma vez',
      icon: <IconStudy size={18} />,
      tone: 'text-accent',
      keywords: 'estudos estudar aula faculdade livro materia criar',
      run: () => go('/estudos?editar=novo'),
    },
    {
      id: 'acao:novo-prato',
      kind: 'acao',
      label: 'Novo prato',
      sub: 'Ingredientes, compras e calorias',
      icon: <IconFork size={18} />,
      tone: 'text-accent',
      keywords: 'alimentacao comida receita refeicao criar',
      run: () => go('/alimentacao?prato=novo'),
    },
    {
      id: 'acao:planejar-refeicoes',
      kind: 'acao',
      label: 'Planejar refeições',
      sub: 'Preencher a semana com os seus pratos',
      icon: <IconFork size={18} />,
      tone: 'text-accent',
      keywords: 'alimentacao comida cardapio almoco jantar semana',
      run: () => go('/alimentacao?preencher=1'),
    },
    {
      id: 'acao:lista-de-compras',
      kind: 'acao',
      label: 'Lista de compras',
      sub: 'O que falta para o plano da semana',
      icon: <IconFork size={18} />,
      tone: 'text-accent',
      keywords: 'alimentacao mercado comprar supermercado feira',
      run: () => go('/alimentacao?compras=1'),
    },
    {
      id: 'acao:lancar',
      kind: 'acao',
      label: 'Lançar gasto ou entrada',
      sub: 'Uma frase, como “mercado 82,40”',
      icon: <IconWallet size={18} />,
      tone: 'text-accent',
      keywords: 'financas dinheiro compra pagar pix cartao criar',
      run: () => go('/financas?lancar=1'),
    },
    {
      id: 'acao:importar-extrato',
      kind: 'acao',
      label: 'Importar extrato',
      sub: 'Do banco ou do cartão, em OFX ou CSV',
      icon: <IconWallet size={18} />,
      tone: 'text-accent',
      keywords: 'financas banco fatura arquivo',
      run: () => go('/financas?importar=1'),
    },
  ]

  const nav: Item[] = [
    {
      to: '/',
      label: 'Dashboard',
      sub: 'O que precisa de atenção agora',
      keys: ['G', 'D'],
      icon: <IconDashboard size={18} />,
    },
    {
      to: '/tarefas',
      label: 'Tarefas',
      sub: 'Lista por prazo e visualizações',
      keys: ['G', 'T'],
      icon: <IconTasks size={18} />,
    },
    {
      to: '/projetos',
      label: 'Projetos',
      sub: 'Kanban, marcos e progresso',
      keys: ['G', 'P'],
      icon: <IconProjects size={18} />,
    },
    {
      to: '/anotacoes',
      label: 'Anotações',
      sub: 'Pastas, editor e vínculos',
      keys: ['G', 'A'],
      icon: <IconNote size={18} />,
    },
    {
      to: '/ideias',
      label: 'Ideias',
      sub: 'O céu, as paradas e as que saíram do papel',
      icon: <IconIdea size={18} />,
    },
    {
      to: '/biblioteca',
      label: 'Biblioteca',
      sub: 'O que falta ler, os atalhos e a estante',
      icon: <IconLibrary size={18} />,
    },
    {
      to: '/habitos',
      label: 'Hábitos',
      sub: 'O dia, a sequência e as metas',
      icon: <IconHabit size={18} />,
    },
    {
      to: '/treinos',
      label: 'Treinos',
      sub: 'Fichas, cargas e treinos feitos',
      icon: <IconWorkout size={18} />,
    },
    {
      to: '/alimentacao',
      label: 'Alimentação',
      sub: 'O plano da semana, as compras e as calorias',
      icon: <IconFork size={18} />,
    },
    {
      to: '/financas',
      label: 'Finanças',
      sub: 'O mês, as contas a pagar e o cartão',
      icon: <IconWallet size={18} />,
    },
    {
      to: '/estudos',
      label: 'Estudos',
      sub: 'A próxima aula, a semana e os cursos',
      icon: <IconStudy size={18} />,
    },
    {
      to: '/revisao',
      label: 'Revisão da semana',
      sub: 'O que foi feito, o que atrasou e o que entra',
      icon: <IconReview size={18} />,
    },
    {
      to: '/espacos',
      label: 'Espaços',
      sub: 'Criar, ordenar e arquivar',
      keys: ['G', 'E'],
      icon: <IconStar size={18} />,
    },
    {
      to: '/lixeira',
      label: 'Lixeira',
      sub: 'O que foi excluído nos últimos 30 dias',
      icon: <IconTrash size={18} />,
    },
    {
      to: '/preferencias',
      label: 'Preferências',
      sub: 'Perfil, fuso e aparência',
      icon: <IconSettings size={18} />,
    },
  ].map((n) => ({
    id: `nav:${n.to}`,
    kind: 'nav' as const,
    label: n.label,
    sub: n.sub,
    keys: n.keys,
    icon: n.icon,
    tone: 'text-fg-2',
    run: () => go(n.to),
  }))

  const workspaceById = new Map(active.map((w) => [w.id, w]))
  const taskItems: Item[] = (tasks.data ?? [])
    .filter(
      (t) => !t.deleted_at && !t.parent_id && workspaceById.has(t.workspace_id) && matches(t.workspace_id),
    )
    .map((t) => {
      const ws = workspaceById.get(t.workspace_id)
      const late = !t.completed_at && isLate(t, now, timeZone)
      const when = t.completed_at
        ? 'concluída'
        : t.due_at
          ? `${late ? 'atrasada · ' : ''}${dueLabel(t, today, timeZone).toLocaleLowerCase('pt-BR')}`
          : 'sem data'
      return {
        id: `tarefa:${t.id}`,
        kind: 'tarefa' as const,
        label: t.title,
        sub: `Tarefa · ${ws?.name ?? ''} · ${when}`,
        tag: 'Tarefa',
        icon: <IconTasks size={18} />,
        tone: ws ? colorOf(ws.color).text : 'text-fg-2',
        run: () => {
          pushRecent(`tarefa:${t.id}`)
          go(`/tarefas?tarefa=${t.id}`)
        },
      }
    })

  const projectItems: Item[] = (projects.data ?? [])
    .filter((p) => !p.archived_at && workspaceById.has(p.workspace_id) && matches(p.workspace_id))
    .map((p) => {
      const ws = workspaceById.get(p.workspace_id)
      const progress = projectProgress(p.id, milestones.data ?? [], tasks.data ?? [])
      return {
        id: `projeto:${p.id}`,
        kind: 'projeto' as const,
        label: p.name,
        sub: `Projeto · ${ws?.name ?? ''} · ${progress.percent}%`,
        tag: 'Projeto',
        icon: <IconProjects size={18} />,
        tone: ws ? colorOf(ws.color).text : 'text-fg-2',
        keywords: `${p.description} ${p.stack.join(' ')}`,
        run: () => {
          pushRecent(`projeto:${p.id}`)
          go(`/projetos/${p.id}`)
        },
      }
    })
  const noteItems: Item[] = (notes.data ?? [])
    .filter((n) => !n.deleted_at && workspaceById.has(n.workspace_id) && matches(n.workspace_id))
    .map((n) => {
      const ws = workspaceById.get(n.workspace_id)
      return {
        id: `nota:${n.id}`,
        kind: 'nota' as const,
        label: n.title || 'Sem título',
        sub: `Nota · ${ws?.name ?? ''}`,
        tag: 'Nota',
        icon: <IconNote size={18} />,
        tone: ws ? colorOf(ws.color).text : 'text-fg-2',
        keywords: `${n.tags.join(' ')} ${plainText(n.content).slice(0, 2000)}`,
        run: () => {
          pushRecent(`nota:${n.id}`)
          go(`/anotacoes/${n.id}`)
        },
      }
    })
  const ideaItems: Item[] = (ideas.data ?? [])
    .filter((i) => !i.became_at && workspaceById.has(i.workspace_id) && matches(i.workspace_id))
    .map((i) => {
      const ws = workspaceById.get(i.workspace_id)
      return {
        id: `ideia:${i.id}`,
        kind: 'ideia' as const,
        label: i.title,
        sub: `Ideia · ${ws?.name ?? ''} · ${stageText(i).toLocaleLowerCase('pt-BR')}`,
        tag: 'Ideia',
        icon: <IconIdea size={18} />,
        tone: ws ? colorOf(ws.color).text : 'text-fg-2',
        keywords: [i.for_whom, i.to_find_out, i.first_step, i.notes].join(' ').slice(0, 2000),
        run: () => {
          pushRecent(`ideia:${i.id}`)
          go(`/ideias?ideia=${i.id}`)
        },
      }
    })
  const habitItems: Item[] = (habits.data ?? [])
    .filter((h) => !h.deleted_at && workspaceById.has(h.workspace_id) && matches(h.workspace_id))
    .map((h) => {
      const ws = workspaceById.get(h.workspace_id)
      return {
        id: `habito:${h.id}`,
        kind: 'habito' as const,
        label: h.name,
        sub: `Hábito · ${ws?.name ?? ''} · ${describeFrequency(h.frequency).toLocaleLowerCase('pt-BR')}`,
        tag: 'Hábito',
        icon: <IconHabit size={18} />,
        tone: ws ? colorOf(ws.color).text : 'text-fg-2',
        run: () => {
          pushRecent(`habito:${h.id}`)
          go(`/habitos?habito=${h.id}`)
        },
      }
    })
  const workoutItems: Item[] = (workouts.data ?? [])
    .filter((w) => !w.deleted_at && workspaceById.has(w.workspace_id) && matches(w.workspace_id))
    .map((w) => {
      const ws = workspaceById.get(w.workspace_id)
      return {
        id: `treino:${w.id}`,
        kind: 'treino' as const,
        label: w.focus ? `${w.name} — ${w.focus}` : w.name,
        sub: `Ficha de treino · ${ws?.name ?? ''}`,
        tag: 'Treino',
        icon: <IconWorkout size={18} />,
        tone: ws ? colorOf(ws.color).text : 'text-fg-2',
        keywords: w.exercises.map((e) => e.name).join(' '),
        run: () => {
          pushRecent(`treino:${w.id}`)
          go(`/treinos?ficha=${w.id}`)
        },
      }
    })
  const courseItems: Item[] = (courses.data ?? [])
    .filter((c) => !c.deleted_at && workspaceById.has(c.workspace_id) && matches(c.workspace_id))
    .map((c) => {
      const ws = workspaceById.get(c.workspace_id)
      const progress = c.lessons.length ? ` · ${doneCount(c)} de ${lessonsOf(c.lessons.length)}` : ''
      return {
        id: `curso:${c.id}`,
        kind: 'curso' as const,
        label: c.name,
        sub: `Curso · ${ws?.name ?? ''}${c.archived_at ? ' · arquivado' : progress}`,
        tag: 'Curso',
        icon: <IconStudy size={18} />,
        tone: ws ? colorOf(ws.color).text : 'text-fg-2',
        keywords: c.lessons
          .map((l) => l.title)
          .join(' ')
          .slice(0, 4000),
        run: () => {
          pushRecent(`curso:${c.id}`)
          go(`/estudos?curso=${c.id}`)
        },
      }
    })
  const eventItems: Item[] = (events.data ?? [])
    .filter((e) => !e.deleted_at && workspaceById.has(e.workspace_id) && matches(e.workspace_id))
    .map((e) => {
      const starts = e.starts_at ? new Date(e.starts_at) : null
      // Numa série, a próxima ocorrência.
      const day = dayToOpen(e, [], today, timeZone)
      return { event: e, starts, day, past: day < today }
    })
    // Os próximos primeiro, do mais perto ao mais longe; depois os que já passaram, do mais recente.
    .sort(
      (a, b) =>
        Number(a.past) - Number(b.past) ||
        (a.past ? -1 : 1) *
          (a.day.localeCompare(b.day) || (a.starts?.getTime() ?? 0) - (b.starts?.getTime() ?? 0)),
    )
    .map(({ event, starts, day }) => {
      const ws = workspaceById.get(event.workspace_id)
      const when = `${relativeDayLabel(day, today)}${starts ? `, ${localTime(starts, timeZone)}` : ''}`
      return {
        id: `evento:${event.id}`,
        kind: 'evento' as const,
        label: event.title,
        sub: `Evento · ${ws?.name ?? ''} · ${when.toLocaleLowerCase('pt-BR')}`,
        tag: 'Evento',
        icon: <IconCalendar size={18} />,
        tone: ws ? colorOf(ws.color).text : 'text-fg-2',
        keywords: `${event.location} ${event.notes.slice(0, 2000)}`,
        run: () => {
          pushRecent(`evento:${event.id}`)
          go(`/agenda?dia=${day}&evento=${event.id}`)
        },
      }
    })
  const linkItems: Item[] = (links.data ?? [])
    .filter((l) => !l.deleted_at && workspaceById.has(l.workspace_id) && matches(l.workspace_id))
    // Atalhos primeiro: são os que se abrem todo dia.
    .sort((a, b) => Number(b.kind === 'shortcut') - Number(a.kind === 'shortcut') || a.position - b.position)
    .map((l) => {
      const ws = workspaceById.get(l.workspace_id)
      const shortcut = l.kind === 'shortcut'
      return {
        id: `link:${l.id}`,
        kind: 'link' as const,
        label: l.title,
        sub: shortcut
          ? `Abre ${domainOf(l.url)} em outra aba`
          : `Link · ${ws?.name ?? ''} · ${domainOf(l.url)} · ${l.read_at ? MEDIA[mediumIn(l)].done.toLocaleLowerCase('pt-BR') : MEDIA[mediumIn(l)].to}`,
        tag: shortcut ? 'Atalho' : 'Link',
        icon: <IconLink size={18} />,
        tone: ws ? colorOf(ws.color).text : 'text-fg-2',
        keywords: `${l.notes} ${l.takeaway}`,
        run: () => {
          pushRecent(`link:${l.id}`)
          // O já lido também: na estante está o que ficou dele, com "Abrir" ao lado.
          if (!shortcut) return go(`/biblioteca?livro=${l.id}`)
          onClose()
          window.open(l.url, '_blank', 'noopener,noreferrer')
        },
      }
    })
  const searchable = [
    ...taskItems,
    ...eventItems,
    ...projectItems,
    ...noteItems,
    ...ideaItems,
    ...linkItems,
    ...habitItems,
    ...workoutItems,
    ...courseItems,
  ]

  const q = normalize(query.trim())
  const groups: Array<{ title: string; items: Item[] }> = []
  const add = (title: string, items: Item[]) => {
    if (items.length) groups.push({ title, items })
  }

  if (!q && scope === 'all') {
    add('Ações rápidas', actions)
    add('Ir para', nav)
    add(
      'Recentes',
      recent.map((id) => searchable.find((item) => item.id === id)).filter((x): x is Item => Boolean(x)),
    )
  } else {
    const pool = [...actions, ...nav, ...searchable].filter(
      (item) =>
        (scope === 'all' || item.kind === scope) &&
        (!q || matchesAll(`${item.label} ${item.sub} ${item.keywords ?? ''}`, q)),
    )
    if (q && (scope === 'all' || scope === 'tarefa' || scope === 'acao')) {
      const text = query.trim()
      const link = readLink(text)
      const home = capture.defaultWorkspace
      add('Criar', [
        ...(link && home
          ? [
              {
                id: 'criar-link',
                kind: 'acao' as const,
                label: `Salvar link “${link.title}”`,
                sub: `${domainOf(link.url)}, para ler depois`,
                icon: <IconLink size={18} />,
                tone: 'text-link',
                run: () => {
                  const { url, title } = link
                  const { id } = library.add({ url, title, kind: 'read', workspace_id: home.id })
                  go(`/biblioteca?livro=${id}`)
                },
              },
            ]
          : []),
        {
          id: 'criar',
          kind: 'acao',
          label: `Criar tarefa “${text}”`,
          sub: 'No espaço atual · use # para o espaço e datas como amanhã',
          keys: ['↵'],
          icon: <IconPlus size={18} />,
          tone: 'text-link',
          run: () => {
            onClose()
            capture.save(capture.parse(text))
          },
        },
      ])
    }
    ;(
      [
        'acao',
        'nav',
        'projeto',
        'evento',
        'nota',
        'ideia',
        'link',
        'habito',
        'treino',
        'curso',
        'tarefa',
      ] as const
    ).forEach((kind) =>
      add(
        GROUP_TITLES[kind],
        pool.filter((item) => item.kind === kind).slice(0, LONG_LISTS.has(kind) ? 12 : undefined),
      ),
    )
  }

  const flat = groups.flatMap((g) => g.items)
  const current = Math.min(selected, Math.max(flat.length - 1, 0))

  useEffect(() => {
    list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' })
  }, [current, query, scope])

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const n = flat.length
    if (event.key === 'ArrowDown' && n) {
      event.preventDefault()
      setSelected((current + 1) % n)
    } else if (event.key === 'ArrowUp' && n) {
      event.preventDefault()
      setSelected((current - 1 + n) % n)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      flat[current]?.run()
    } else if (event.key === 'Tab') {
      event.preventDefault()
      const index = SCOPES.findIndex(([id]) => id === scope)
      const next = SCOPES[(index + (event.shiftKey ? SCOPES.length - 1 : 1)) % SCOPES.length]
      if (next) setScope(next[0])
      setSelected(0)
    } else if (event.key === 'Escape') {
      // Primeiro Esc limpa a busca e o filtro; o segundo fecha.
      event.preventDefault()
      if (query || scope !== 'all') {
        setQuery('')
        setScope('all')
        setSelected(0)
      } else {
        onClose()
      }
    }
  }

  let index = -1
  return (
    <div className="flex max-h-[min(640px,calc(100dvh-24px))] w-full flex-col overflow-hidden rounded-[24px] glass-strong md:max-h-[calc(100dvh-160px)] md:w-[680px] md:max-w-full">
      <div className="flex items-center gap-3 border-b border-divider px-[18px] focus-within:border-accent/50">
        <IconSearch size={20} className="shrink-0 text-fg-3" />
        <input
          ref={input}
          data-autofocus
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="paleta-resultados"
          aria-autocomplete="list"
          aria-activedescendant={flat.length ? `paleta-item-${current}` : undefined}
          aria-label="Buscar ou executar um comando"
          placeholder="Buscar ou executar um comando…"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setSelected(0)
          }}
          onKeyDown={onKeyDown}
          className="min-h-[62px] min-w-0 flex-1 border-0 bg-transparent text-[17px] text-fg-1 outline-none placeholder:text-fg-3 focus-visible:shadow-none"
        />
        <Kbd className="max-md:hidden">Esc</Kbd>
      </div>

      <div
        role="group"
        aria-label="Filtrar resultados"
        className="no-scrollbar flex gap-1.5 overflow-x-auto px-3.5 pt-3 pb-1"
      >
        {SCOPES.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={scope === id}
            onClick={() => {
              setScope(id)
              setSelected(0)
              input.current?.focus()
            }}
            className={cn(
              'min-h-9 shrink-0 cursor-pointer rounded-[10px] border px-3 text-[12.5px] font-medium focus-visible:shadow-focus',
              scope === id
                ? 'border-line-strong bg-fill-active text-fg-1'
                : 'border-line bg-transparent text-fg-2 hover:text-fg-1',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        ref={list}
        id="paleta-resultados"
        role="listbox"
        aria-label="Resultados"
        className="min-h-0 flex-1 overflow-y-auto px-2 pt-1 pb-2"
      >
        {groups.map((group, g) => (
          <div key={group.title} role="group" aria-labelledby={`paleta-grupo-${g}`} className="pt-2">
            <div id={`paleta-grupo-${g}`} className="px-3 pt-1 pb-1.5 eyebrow">
              {group.title}
            </div>
            {group.items.map((item) => {
              index += 1
              const i = index
              const on = i === current
              return (
                // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- o teclado é tratado no campo (combobox com aria-activedescendant)
                <div
                  key={item.id}
                  id={`paleta-item-${i}`}
                  role="option"
                  tabIndex={-1}
                  aria-selected={on}
                  onMouseMove={() => {
                    if (!on) setSelected(i)
                  }}
                  onClick={() => item.run()}
                  className={cn(
                    'flex min-h-[52px] cursor-pointer items-center gap-3 rounded-[13px] px-3 py-1.5',
                    on ? 'bg-accent/16 inset-ring inset-ring-accent/40' : '',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-[10px] bg-fill-strong',
                      item.tone,
                    )}
                  >
                    {item.icon}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[14px] font-medium">{item.label}</span>
                    <span className="truncate text-caption text-fg-3">{item.sub}</span>
                  </span>
                  {on ? (
                    <span aria-hidden="true" className="text-[15px] text-fg-2">
                      ↵
                    </span>
                  ) : item.keys?.length ? (
                    <span className="hidden gap-1 md:flex">
                      {item.keys.map((k) => (
                        <Kbd key={k}>{k}</Kbd>
                      ))}
                    </span>
                  ) : item.tag ? (
                    <span className="text-caption text-fg-3">{item.tag}</span>
                  ) : null}
                </div>
              )
            })}
          </div>
        ))}
        {sources.some((q) => q.isPending) ? (
          <div aria-label="Carregando seus dados" className="flex flex-col gap-2 px-[18px] py-3">
            <Skeleton className="h-11 w-full rounded-[12px]" />
            <Skeleton className="h-11 w-4/5 rounded-[12px]" />
          </div>
        ) : failedSources.length ? (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-x-3 gap-y-1 px-[18px] py-3 text-caption"
          >
            <span className="text-danger-fg">
              ! Parte dos seus dados não carregou; a busca pode estar incompleta.
            </span>
            <button
              type="button"
              onClick={() => failedSources.forEach((q) => void q.refetch())}
              className="min-h-11 cursor-pointer rounded-[10px] px-2 font-semibold text-blue-soft hover:text-fg-1 focus-visible:shadow-focus"
            >
              Tentar de novo
            </button>
          </div>
        ) : null}
        {flat.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 px-6 py-10 text-center">
            <span className="font-display text-[15px] font-semibold">
              Nada encontrado para “{query.trim()}”
            </span>
            <span className="text-caption text-fg-3">Tente outro termo ou troque o filtro acima.</span>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-divider px-[18px] py-3 text-caption text-fg-3">
        <span className="hidden gap-4 md:flex">
          <span>
            <b className="font-semibold text-fg-2">↑ ↓</b> navegar
          </span>
          <span>
            <b className="font-semibold text-fg-2">↵</b> abrir
          </span>
          <span>
            <b className="font-semibold text-fg-2">Tab</b> trocar filtro
          </span>
        </span>
        <span className="ml-auto flex items-center gap-1.5">
          Em
          {filtered ? <WorkspaceDot color={filtered.color} /> : null}
          <span className="font-medium text-fg-2">{filtered ? filtered.name : 'Todos os espaços'}</span>
        </span>
      </div>
    </div>
  )
}
