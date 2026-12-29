import { type ReactNode } from 'react'
import { Link } from 'react-router'

import {
  Button,
  IconCheck,
  IconClose,
  IconPlay,
  IconPlus,
  Sheet,
  SheetTitle,
  Steps,
  toast,
} from '@/components/ui'
import { useNoteMutations, useNotes } from '@/features/notes'
import { cn } from '@/lib/cn'
import { localDateKey } from '@/lib/dates'

import {
  DOUBT_TAG,
  SOLVED_TAG,
  type Studies,
  useCourseMutations,
  useStartStudy,
  useStudyMutations,
} from '../hooks'
import { blockDay, capital, clockOf, dateSoon, hours, lessonsOf, pastDay, roughHours } from '../labels'
import { doneCount, finishedSessions, type Module, modulesOf, nextLesson, studiedMs } from '../logic'
import { type Course, KIND_LABELS, type Lesson } from '../types'
import { courseFoot, courseMs, courseSteps } from './course-view'
import { PaceText } from './CoursePane'
import { Dot } from './parts'

const SHOWN_TIMES = 8

/** O curso por dentro: aulas, blocos, provas, dúvidas e o tempo de cada dia. */
export function CourseSheet({
  course,
  studies,
  onClose,
  onEdit,
  onBlock,
  onExam,
}: {
  course: Course
  studies: Studies
  onClose: () => void
  onEdit: () => void
  onBlock: () => void
  onExam: () => void
}) {
  const { archive, set } = useCourseMutations()
  const start = useStartStudy()
  const { sessions, running } = studies
  const next = nextLesson(course)
  const modules = modulesOf(course.lessons)
  const done = doneCount(course)
  const foot = courseFoot(course, studies)
  const archived = course.archived_at !== null
  const ms = courseMs(sessions, course.id)

  return (
    <Sheet open onClose={onClose} label={course.name}>
      <div className="flex min-h-0 w-full flex-1 flex-col gap-6 overflow-y-auto p-5 glass-strong md:rounded-widget">
        <div className="flex flex-col gap-4">
          <SheetTitle onClose={onClose}>{course.name}</SheetTitle>
          <p className="m-0 -mt-3 text-ui text-fg-3">
            {KIND_LABELS[course.kind]}
            {ms ? ` · ${roughHours(ms)} de estudo` : ''}
            {archived ? ' · arquivado' : ''}
          </p>
          {course.lessons.length ? (
            <div className="flex flex-col gap-2">
              <Steps steps={courseSteps(course)} />
              <p className="m-0 flex flex-wrap justify-between gap-x-3 text-[13px] text-fg-2">
                <span>
                  <strong className="font-semibold text-fg-1">{done}</strong> de{' '}
                  {lessonsOf(course.lessons.length)}
                </span>
                <span className="text-fg-3">{foot.ahead}</span>
              </p>
              <p className="m-0 text-[13px]">
                <PaceText foot={foot} />
              </p>
            </div>
          ) : null}
          {archived ? (
            <Button onClick={() => set(course.id, { archived_at: null })}>Tirar do arquivo</Button>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {next || !course.lessons.length ? (
                <Button className="flex-1" onClick={() => start(course, next)}>
                  <IconPlay />
                  {running ? 'Voltar para a aula' : 'Estudar agora'}
                </Button>
              ) : null}
              <Button variant="glass" className="flex-1" onClick={onBlock}>
                Marcar bloco
              </Button>
            </div>
          )}
        </div>

        <Part title="Aulas">
          {course.lessons.length ? (
            modules.map((module, i) => (
              <ModuleLessons
                key={`${i}:${module.name}`}
                module={module}
                course={course}
                current={next}
                alone={modules.length === 1}
                busy={archived || Boolean(running)}
                onStudy={(lesson) => start(course, lesson)}
              />
            ))
          ) : (
            <Empty>
              Este curso não tem lista. Cole as aulas em <TextButton onClick={onEdit}>Editar</TextButton> para
              ver o progresso.
            </Empty>
          )}
        </Part>

        <Blocks course={course} studies={studies} />
        <Exams course={course} studies={studies} onAdd={archived ? undefined : onExam} />
        <Doubts course={course} studies={studies} />
        <Times course={course} studies={studies} />

        <div className="mt-auto flex gap-2.5 pt-2">
          <Button variant="glass" className="flex-1" onClick={onEdit}>
            Editar
          </Button>
          {archived ? null : (
            <Button
              variant="glass"
              className="flex-1"
              onClick={() => {
                archive(course)
                onClose()
              }}
            >
              Arquivar
            </Button>
          )}
        </div>
      </div>
    </Sheet>
  )
}

const Part = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <section aria-label={title} className="flex flex-col gap-2 border-t border-divider pt-4">
    <div className="flex min-h-11 items-center justify-between gap-3">
      <h3 className="m-0 font-display text-widget">{title}</h3>
      {action}
    </div>
    {children}
  </section>
)

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="m-0 text-ui leading-normal text-fg-3">{children}</p>
)

const TextButton = ({ children, onClick }: { children: string; onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className="hit-area cursor-pointer rounded-tag border-0 bg-transparent p-0 font-medium text-link focus-visible:shadow-focus"
  >
    {children}
  </button>
)

function ModuleLessons({
  module,
  course,
  current,
  alone,
  busy,
  onStudy,
}: {
  module: Module
  course: Course
  current: Lesson | undefined
  alone: boolean
  busy: boolean
  onStudy: (lesson: Lesson) => void
}) {
  const { mark } = useCourseMutations()
  const list = (
    <ul className="m-0 flex list-none flex-col p-0">
      {module.lessons.map((lesson) => {
        const done = lesson.done_at !== null
        return (
          <li key={lesson.id} className="flex items-center gap-1 rounded-item hover:bg-hover">
            <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-item px-2 py-1.5 has-focus-visible:shadow-focus">
              <input
                type="checkbox"
                checked={done}
                onChange={() => mark(course, lesson.id, !done)}
                className="sr-only"
              />
              <Dot done={done} now={lesson.id === current?.id} />
              <span className={cn('min-w-0 text-[14px] break-words', done ? 'text-fg-3' : 'text-fg-1')}>
                {lesson.title}
              </span>
            </label>
            {done || busy ? null : (
              <Button
                variant="icon"
                size="sm"
                aria-label={`Estudar: ${lesson.title}`}
                onClick={() => onStudy(lesson)}
              >
                <IconPlay size={15} />
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
  if (alone) return list
  return (
    <details open={current ? module.lessons.includes(current) : false} className="group/module">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-item px-2 text-[14px] font-semibold hover:bg-hover focus-visible:shadow-focus [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="text-fg-3 transition-transform group-open/module:rotate-90">
          ›
        </span>
        <span className="min-w-0 flex-1 truncate">{module.name || 'Sem módulo'}</span>
        <span className="flex items-center gap-1.5 text-[13px] font-normal text-fg-3 tabular">
          {module.done === module.lessons.length ? <IconCheck size={13} className="text-success" /> : null}
          {module.done} de {module.lessons.length}
        </span>
      </summary>
      {list}
    </details>
  )
}

const rowLink =
  'flex min-h-11 items-center justify-between gap-3 rounded-item px-2 py-1.5 text-[14px] text-fg-1 no-underline hover:bg-hover focus-visible:shadow-focus'

function Blocks({ course, studies }: { course: Course; studies: Studies }) {
  const { ahead, today, timeZone } = studies
  const blocks = ahead.filter((block) => block.courseId === course.id).slice(0, 4)
  if (!blocks.length) return null
  return (
    <Part title="Blocos marcados">
      <ul className="m-0 list-none p-0">
        {blocks.map((block) => (
          <li key={block.key}>
            <Link to={block.path} className={rowLink}>
              <span>
                {capital(blockDay(block.day, today))}, {clockOf(block.startsAt, timeZone)}
              </span>
              <span className="text-[13px] text-fg-3">{hours(block.endsAt - block.startsAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Part>
  )
}

function Exams({
  course,
  studies,
  onAdd,
}: {
  course: Course
  studies: Studies
  onAdd: (() => void) | undefined
}) {
  const { exams, today } = studies
  const list = exams.filter((exam) => exam.courseId === course.id).sort((a, b) => a.day.localeCompare(b.day))
  if (!list.length && !onAdd) return null
  return (
    <Part
      title="Provas e entregas"
      action={
        onAdd ? (
          <Button variant="text" size="sm" className="-mr-2" onClick={onAdd}>
            <IconPlus size={14} />
            Adicionar
          </Button>
        ) : null
      }
    >
      {list.length ? (
        <ul className="m-0 list-none p-0">
          {list.map((exam) => (
            <li key={exam.id}>
              <Link to={`/tarefas?tarefa=${exam.id}`} className={rowLink}>
                <span className="min-w-0 break-words">{exam.title}</span>
                <span
                  className={cn(
                    'shrink-0 text-[13px]',
                    exam.day < today ? 'font-semibold text-danger-fg' : 'text-fg-3',
                  )}
                >
                  {exam.day < today ? '! ' : ''}
                  {dateSoon(exam.day, today)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Ficam nas suas tarefas e no calendário, com o prazo.</Empty>
      )}
    </Part>
  )
}

function Doubts({ course, studies }: { course: Course; studies: Studies }) {
  const notes = useNotes()
  const { update } = useNoteMutations()
  const list = studies.doubts.filter((doubt) => doubt.courseId === course.id)
  if (!list.length) return null

  function solve(id: string) {
    const tags = notes.data?.find((note) => note.id === id)?.tags ?? []
    update.mutate({ id, patch: { tags: [...tags.filter((tag) => tag !== DOUBT_TAG), SOLVED_TAG] } })
    toast({
      message: 'Dúvida resolvida',
      action: { label: 'Desfazer', onClick: () => update.mutate({ id, patch: { tags } }) },
    })
  }
  return (
    <Part title="Dúvidas">
      <ul className="m-0 list-none p-0">
        {list.map((doubt) => (
          <li key={doubt.id} className="flex items-center">
            <Link to={`/anotacoes/${doubt.id}`} className={cn(rowLink, 'min-w-0 flex-1')}>
              <span className="min-w-0 break-words">{doubt.title.replace(/^Dúvida: /, '')}</span>
            </Link>
            <Button variant="text" size="sm" className="-mr-2" onClick={() => solve(doubt.id)}>
              Resolver
            </Button>
          </li>
        ))}
      </ul>
    </Part>
  )
}

function Times({ course, studies }: { course: Course; studies: Studies }) {
  const { remove } = useStudyMutations()
  const { today, timeZone } = studies
  const all = finishedSessions(studies.sessions).filter((s) => s.course_id === course.id)
  if (!all.length) return null
  const titles = new Map(course.lessons.map((lesson) => [lesson.id, lesson.title]))
  return (
    <Part title="Tempo de estudo">
      <ul className="m-0 list-none p-0">
        {all.slice(0, SHOWN_TIMES).map((session) => {
          const title = titles.get(session.lesson_id ?? '') ?? 'Estudo livre'
          const time = hours(studiedMs(session, 0))
          const day = capital(pastDay(localDateKey(new Date(session.started_at), timeZone), today))
          return (
            <li key={session.id} className="flex items-center gap-2 pl-2">
              <span className="min-w-0 flex-1 py-1.5 text-[14px]">
                <span className="block truncate">{title}</span>
                <span className="block text-[13px] text-fg-3">{day}</span>
              </span>
              <span className="text-[14px] tabular">{time}</span>
              <Button
                variant="text"
                className="size-11 px-0!"
                aria-label={`Apagar ${time} de ${title}, ${day.toLocaleLowerCase('pt-BR')}`}
                onClick={() => remove(session)}
              >
                <IconClose size={15} />
              </Button>
            </li>
          )
        })}
      </ul>
      {all.length > SHOWN_TIMES ? <Empty>E mais {all.length - SHOWN_TIMES} antes disso.</Empty> : null}
    </Part>
  )
}
