import { type ReactNode, useContext } from 'react'
import { Link } from 'react-router'

import { Button, IconCheck, IconStudy, IconTurn, isCalm, Led, Pane } from '@/components/ui'
import { projectLine, useMilestones, useProjects } from '@/features/projects'
import { CourseOptions, useTasks } from '@/features/tasks'
import { cn } from '@/lib/cn'

import { useMentionsOf } from '../hooks'
import { extractLinks, routeOf } from '../links'
import { type LinkRef, type Note } from '../types'
import { type NotesData } from '../useNotesData'
import { dueLook, editedText, isBlank, isLoose, itemsOf, nameOf, upperFirst } from '../wall'
import { Dot, ProjectMark, quietButton } from './parts'

type Props = {
  note: Note
  /** O texto como está na folha agora, antes mesmo de salvar. */
  markdown: string
  data: NotesData
  /** O filtro do mural, para voltar a ele por qualquer caminho. */
  search: string
  onTurnAll: () => void
  onLink: (from: HTMLElement) => void
}

const NEARBY = 4

/** Do lado da folha: o que ficou só aqui, a que ela se liga, quem a cita e as vizinhas. */
export function NoteRail({ note, markdown, data, search, onTurnAll, onLink }: Props) {
  const items = itemsOf({ id: note.id, content: markdown }, data.find)
  const loose = items.filter(isLoose).length
  const known = items.filter((item) => item.task && !item.done).length

  const cited = useMentionsOf('note', note.id).filter((mention) => mention.id !== note.id)
  const byId = new Map(data.notes.filter((n) => !n.deleted_at && !isBlank(n)).map((n) => [n.id, n]))
  const citing = cited.flatMap(({ id }) => byId.get(id) ?? [])
  const links = extractLinks(markdown).filter((ref) => !(ref.type === 'note' && ref.id === note.id))

  const shown = new Set([note.id, ...citing.map((n) => n.id), ...links.map((ref) => ref.id)])
  const others = [...byId.values()].filter((n) => !shown.has(n.id))
  const folder = note.folder_id ? data.folders.get(note.folder_id) : undefined
  const inFolder = folder ? others.filter((n) => n.folder_id === folder.id) : []
  const nearby = (inFolder.length ? inFolder : others).slice(0, NEARBY)

  const noteRow = (n: Note) => (
    <Row
      key={n.id}
      to={`/anotacoes/${n.id}${search}`}
      morph
      icon={<Dot className={cn('mx-1', data.spaces.get(n.workspace_id)?.dotClass)} />}
      title={nameOf(n)}
      sub={upperFirst(editedText(n, data.clock))}
    />
  )

  return (
    <aside
      aria-label="Em volta desta nota"
      className="flex min-w-0 flex-col gap-3.5 md:gap-4 md:max-[62.5rem]:block md:max-[62.5rem]:columns-2 md:max-[62.5rem]:*:mb-4 md:max-[62.5rem]:*:break-inside-avoid"
    >
      {loose ? (
        <Pane aria-label="Em aberto nesta nota" className="gap-3! md:p-5!">
          <div className="flex items-center gap-[18px]">
            <Led text={String(loose)} className="h-[52px]" />
            <div>
              <p className="m-0 font-display text-[17px] leading-[1.2] font-medium tracking-[-0.02em] text-fg-2">
                <span className="sr-only">{loose} </span>
                {loose === 1 ? 'item em aberto' : 'itens em aberto'}{' '}
                <strong className="font-semibold text-fg-1 min-[62.5rem]:block">só nesta nota</strong>
              </p>
              {known ? <p className="m-0 mt-1 text-[13.5px] text-fg-2">Mais {known} já em Tarefas.</p> : null}
            </div>
          </div>
          <Button variant="glass" onClick={onTurnAll}>
            <IconTurn size={17} />
            {loose === 1 ? 'Virar tarefa' : `Criar as ${loose} tarefas`}
          </Button>
        </Pane>
      ) : null}

      <Pane aria-label="Ligações" className="gap-3! md:p-5!">
        <Heading>Ligada a</Heading>
        <Linked
          links={links}
          data={data}
          noteRow={(id) => {
            const linked = byId.get(id)
            return linked ? noteRow(linked) : null
          }}
        />
        {citing.length ? (
          <>
            <Heading className="mt-1">Citada em</Heading>
            <ul className="m-0 flex list-none flex-col p-0">{citing.map(noteRow)}</ul>
          </>
        ) : null}
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={(event) => onLink(event.currentTarget)}
          className={cn(quietButton, '-my-2 -ml-1.5 self-start')}
        >
          Ligar a outra coisa
        </button>
      </Pane>

      {nearby.length ? (
        <Pane aria-label="Outras notas" className="gap-3! md:p-5!">
          <Heading>{inFolder.length ? `Também em ${folder?.name}` : 'Mexidas há pouco'}</Heading>
          <ul className="m-0 flex list-none flex-col p-0">{nearby.map(noteRow)}</ul>
        </Pane>
      ) : null}
    </aside>
  )
}

const Heading = ({ className, children }: { className?: string; children: ReactNode }) => (
  <h2 className={cn('m-0 font-display text-[15.5px] font-semibold tracking-[-0.015em]', className)}>
    {children}
  </h2>
)

function Linked({
  links,
  data,
  noteRow,
}: {
  links: LinkRef[]
  data: NotesData
  noteRow: (id: string) => ReactNode
}) {
  const projects = useProjects().data ?? []
  const milestones = useMilestones().data ?? []
  const tasks = useTasks().data ?? []
  const courses = useContext(CourseOptions)
  const rows = links.flatMap((ref) => {
    if (ref.type === 'note') return noteRow(ref.id) ?? []
    if (ref.type === 'project') {
      const project = projects.find((p) => p.id === ref.id)
      if (!project || project.deleted_at) return []
      const mine = <T extends { project_id: string | null; deleted_at?: string | null }>(list: T[]) =>
        list.filter((x) => x.project_id === project.id && !x.deleted_at)
      return (
        <Row
          key={ref.id}
          to={routeOf(ref)}
          icon={<ProjectMark />}
          title={project.name}
          sub={projectLine(project, mine(milestones), mine(tasks), data.clock)}
        />
      )
    }
    if (ref.type === 'task') {
      const task = data.find(ref.id)
      if (!task) return []
      const due = dueLook(task, data.clock)
      return (
        <Row
          key={ref.id}
          to={routeOf(ref)}
          icon={<IconCheck size={16} className="text-fg-3" />}
          title={task.title}
          sub={due.tone === 'none' ? 'Sem data' : upperFirst(due.text)}
          late={due.tone === 'late'}
        />
      )
    }
    const course = courses.find((c) => c.id === ref.id)
    return course ? (
      <Row
        key={ref.id}
        to={routeOf(ref)}
        icon={<IconStudy size={16} className="text-fg-3" />}
        title={course.name}
        sub="Curso"
      />
    ) : (
      []
    )
  })
  if (!rows.length) return <p className="m-0 text-[13.5px] text-fg-2">Nenhum projeto ou nota ainda.</p>
  return <ul className="m-0 flex list-none flex-col p-0">{rows}</ul>
}

const Row = ({
  to,
  icon,
  title,
  sub,
  late = false,
  morph = false,
}: {
  to: string
  icon: ReactNode
  title: string
  sub: string
  late?: boolean
  /** De folha para folha, a página troca no lugar. */
  morph?: boolean
}) => (
  <li>
    <Link
      to={to}
      viewTransition={morph && !isCalm()}
      className="-mx-2 flex min-h-12 items-center gap-[11px] rounded-xl px-2 py-1.5 text-[14px] leading-[1.35] font-medium text-fg-1 no-underline hover:bg-hover focus-visible:shadow-focus"
    >
      <span className="grid w-4 shrink-0 place-items-center">{icon}</span>
      <span className="min-w-0">
        <span className="line-clamp-2 [overflow-wrap:anywhere]">{title}</span>
        <span className={cn('block text-[12.5px] font-normal', late ? 'text-danger-soft' : 'text-fg-3')}>
          {sub}
        </span>
      </span>
    </Link>
  </li>
)
