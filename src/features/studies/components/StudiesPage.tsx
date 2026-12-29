import { type ReactNode, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { Button, EmptyState, ErrorState, IconPlus, IconStudy, Pane, Skeleton } from '@/components/ui'
import { EventForm } from '@/features/calendar'
import { WorkspaceFilter } from '@/features/workspaces'
import { addDays, localParts } from '@/lib/dates'
import { cn } from '@/lib/cn'
import { useOnline } from '@/lib/sync/useOnline'

import { DOUBT_TAG, type Studies, useStudies } from '../hooks'
import { type InsightAction } from '../insights'
import { weekTitle } from '../labels'
import { averageLessonMs, type Choice, MINUTE, nextUp } from '../logic'
import { type Course } from '../types'
import { CourseForm } from './CourseForm'
import { AddCourse, CoursePane } from './CoursePane'
import { CourseSheet } from './CourseSheet'
import { Hero } from './Hero'
import { LookPane } from './LookPane'
import { ArchivedSheet, ExamSheet, GoalSheet, SwapSheet } from './Sheets'
import { WeekPane } from './WeekPane'
import { YearPane } from './YearPane'

const PANELS = ['curso', 'editar', 'bloco', 'meta', 'prova', 'trocar', 'arquivados'] as const
type Panel = (typeof PANELS)[number]
type Open = (panel: Panel, value?: string) => void

/** Estudos: a próxima aula, a semana, os cursos e o ano. */
export function StudiesPage() {
  const studies = useStudies()
  const online = useOnline()
  const [params, setParams] = useSearchParams()
  const [picked, setPicked] = useState<Choice | null>(null)
  const panel = PANELS.find((key) => params.has(key))
  const open: Open = (key, value = '1') => setParams({ [key]: value }, { replace: Boolean(panel) })
  const close = () => setParams({}, { replace: true })
  const { courses, archived, running, week } = studies
  const ready = !studies.isPending && !studies.isError
  const empty = ready && !courses.length && !running

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-1">
        <h1 className="m-0 flex-1 font-display text-[28px] leading-[1.05] font-semibold tracking-[-0.025em] whitespace-nowrap md:text-[36px]">
          Estudos{' '}
          <span className="font-medium text-fg-3 max-md:block max-md:text-[15px] max-md:leading-normal max-md:tracking-normal">
            {weekTitle(week.days[0]?.day ?? studies.today)}
          </span>
        </h1>
        {ready && !empty ? (
          <Button variant="glass" onClick={() => open('editar', 'novo')}>
            <IconPlus size={16} />
            Novo curso
          </Button>
        ) : null}
        <WorkspaceFilter className="max-md:w-[calc(100%+2rem)]" />
      </div>
      {studies.isError ? (
        <Pane>
          <ErrorState
            title="Não deu para carregar os estudos"
            description="Confira a conexão e tente de novo. O que você já registrou está salvo."
            onRetry={studies.refetch}
          />
        </Pane>
      ) : studies.isPending ? (
        online ? (
          <Loading />
        ) : (
          <Pane>
            <EmptyState
              tone="neutral"
              title="Falta abrir uma vez com internet"
              description="Depois da primeira vez, os cursos e o cronômetro funcionam sem conexão."
            />
          </Pane>
        )
      ) : empty ? (
        <Pane className="md:p-10!">
          <EmptyState
            tone="accent"
            icon={<IconStudy size={24} />}
            title={studies.filtered ? 'Nenhum curso neste espaço' : 'Nenhum curso ainda'}
            description="Dê um nome e cole a lista de aulas. O app mostra a próxima, conta o tempo e diz quando você termina."
            actions={
              <>
                <Button onClick={() => open('editar', 'novo')}>
                  <IconPlus size={16} />
                  Criar curso
                </Button>
                {archived.length ? (
                  <Button variant="glass" onClick={() => open('arquivados')}>
                    Ver arquivados
                  </Button>
                ) : null}
              </>
            }
          />
        </Pane>
      ) : (
        <Board studies={studies} picked={picked} open={open} />
      )}
      {ready && panel ? (
        <Panels
          key={`${panel}:${params.get(panel)}`}
          {...{ panel, studies, open, close, setPicked }}
          value={params.get(panel) ?? ''}
        />
      ) : null}
    </>
  )
}

const Loading = () => (
  <div
    role="status"
    aria-busy="true"
    aria-label="Carregando estudos"
    className="grid gap-3.5 md:gap-5 xl:grid-cols-12"
  >
    <Skeleton className="h-[380px] rounded-panel xl:col-span-7" />
    <Skeleton className="h-[380px] rounded-panel xl:col-span-5" />
    {[0, 1, 2].map((i) => (
      <Skeleton key={i} className="h-56 rounded-panel xl:col-span-4" />
    ))}
  </div>
)

/** Até dois ou quatro cartões ficam em duas colunas; mais que isso, em três. O que sobra no tablet ocupa a linha. */
function spanFor(i: number, count: number) {
  const alone = count % 2 === 1 && i === count - 1
  return cn(alone ? 'md:col-span-12' : 'md:col-span-6', count > 2 && count !== 4 && 'xl:col-span-4')
}

function Board({ studies, picked, open }: { studies: Studies; picked: Choice | null; open: Open }) {
  const navigate = useNavigate()
  const { courses, sessions, ahead, today, insights, archived } = studies
  const next = nextUp(courses, sessions, ahead, today, picked)
  const invite = courses.length === 1 || (courses.length % 3 === 2 && courses.length > 2)
  const tiles = courses.length + Number(invite)
  const look = insights.length > 0
  function act(action: InsightAction) {
    if (action.to === 'block') open('bloco', action.courseId)
    else if (action.courseId) open('curso', action.courseId)
    else void navigate(`/anotacoes?etiqueta=${encodeURIComponent(DOUBT_TAG)}`)
  }
  return (
    <>
      <div className="grid grid-cols-1 gap-3.5 md:gap-5 xl:grid-cols-12">
        <Hero
          studies={studies}
          next={next}
          onSwap={() => open('trocar')}
          onBlock={() => open('bloco', next?.course.id)}
          onNew={() => open('editar', 'novo')}
        />
        <WeekPane studies={studies} onGoal={() => open('meta')} />
      </div>
      <section aria-label="Cursos" className="grid grid-cols-1 gap-3.5 md:grid-cols-12 md:gap-5">
        <h2 className="sr-only">Cursos</h2>
        {courses.map((course, i) => (
          <CoursePane
            key={course.id}
            course={course}
            studies={studies}
            onOpen={() => open('curso', course.id)}
            className={spanFor(i, tiles)}
          />
        ))}
        {invite ? (
          <AddCourse onClick={() => open('editar', 'novo')} className={spanFor(tiles - 1, tiles)} />
        ) : null}
      </section>
      <div className="grid grid-cols-1 gap-3.5 md:gap-5 xl:grid-cols-12">
        <YearPane year={studies.year} className={look ? 'xl:col-span-8' : 'xl:col-span-12'} />
        {look ? <LookPane insights={insights} onAction={act} className="xl:col-span-4" /> : null}
      </div>
      {archived.length ? (
        <Button variant="text" className="self-center" onClick={() => open('arquivados')}>
          Ver arquivados ({archived.length})
        </Button>
      ) : null}
    </>
  )
}

function Panels({
  panel,
  value,
  studies,
  open,
  close,
  setPicked,
}: {
  panel: Panel
  value: string
  studies: Studies
  open: Open
  close: () => void
  setPicked: (choice: Choice) => void
}): ReactNode {
  const { courses, archived, allCourses, today } = studies
  const course = allCourses.find((c) => c.id === value && !c.deleted_at)

  if (panel === 'editar')
    return course || (value === 'novo' && studies.hasSpace) ? (
      <CourseForm course={course} studies={studies} onClose={(id) => (id ? open('curso', id) : close())} />
    ) : null
  if (panel === 'meta') return <GoalSheet studies={studies} onClose={close} />
  if (panel === 'trocar') return <SwapSheet studies={studies} onPick={setPicked} onClose={close} />
  if (panel === 'arquivados' && archived)
    return <ArchivedSheet studies={studies} onOpen={(id) => open('curso', id)} onClose={close} />
  if (panel === 'bloco') return <BlockForm course={course ?? courses[0]} studies={studies} onClose={close} />
  if (!course) return null
  if (panel === 'prova')
    return <ExamSheet course={course} today={today} onClose={() => open('curso', course.id)} />
  return (
    <CourseSheet
      course={course}
      studies={studies}
      onClose={close}
      onEdit={() => open('editar', course.id)}
      onBlock={() => open('bloco', course.id)}
      onExam={() => open('prova', course.id)}
    />
  )
}

/** O bloco é um evento do calendário: usa o mesmo formulário, já preenchido com o curso. */
function BlockForm({
  course,
  studies,
  onClose,
}: {
  course: Course | undefined
  studies: Studies
  onClose: () => void
}) {
  const { now, today, timeZone, sessions } = studies
  const { hour } = localParts(now, timeZone)
  const late = hour >= 21
  const average = averageLessonMs(sessions, course?.id)
  // Uma aula cabe no bloco com folga: de quinze em quinze minutos, no mínimo uma hora.
  const duration = Math.max(60, Math.ceil((average ?? 0) / MINUTE / 15) * 15)
  return (
    <EventForm
      initial={{
        day: late ? addDays(today, 1) : today,
        minutes: (late ? 19 : hour + 1) * 60,
        duration,
        ...(course
          ? { title: `Estudar ${course.name}`, courseId: course.id, workspaceId: course.workspace_id }
          : {}),
      }}
      onClose={onClose}
    />
  )
}
