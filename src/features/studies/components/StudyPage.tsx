import { type RefObject, useImperativeHandle, useRef, useState } from 'react'
import { type NavigateFunction, useNavigate } from 'react-router'

import {
  Button,
  EmptyState,
  ErrorState,
  fieldClass,
  IconPause,
  IconPlay,
  IconStudy,
  Input,
  Led,
  Pane,
  Skeleton,
  SlideButton,
  Steps,
} from '@/components/ui'
import { cn } from '@/lib/cn'
import { useNow } from '@/lib/useNow'

import { type Studies, useDoubt, useStudies, useStudyMutations } from '../hooks'
import { days, hours, lessonsOf, timer } from '../labels'
import { averageLessonMs, isFinished, LONG_MS, MINUTE, moduleAt, nextLesson, studiedMs } from '../logic'
import { type Course, type Lesson, type StudySession } from '../types'
import { lessonSteps } from './course-view'
import { Big, Dot, Head } from './parts'

const TICKS = 60

type Finished = { courseId: string; lessonId: string; ms: number; undo: () => void }
type DoubtHandle = { flush: () => void }

/** Estudando: o cronômetro da aula e, ao concluir, o que ela somou. */
export function StudyPage() {
  const studies = useStudies()
  const { saving, start } = useStudyMutations()
  const navigate = useNavigate()
  const [finished, setFinished] = useState<Finished | null>(null)
  const { running, allCourses } = studies

  if (studies.isError)
    return (
      <Pane>
        <ErrorState
          title="Não deu para abrir o estudo"
          description="Confira a conexão e tente de novo. O tempo continua contando."
          onRetry={studies.refetch}
        />
      </Pane>
    )
  if (studies.isPending || (saving && !running && !finished))
    return (
      <div role="status" aria-busy="true" aria-label="Abrindo o estudo" className="grid gap-5 lg:grid-cols-2">
        <Skeleton className="h-[560px] rounded-panel" />
        <Skeleton className="h-[560px] rounded-panel max-lg:hidden" />
      </div>
    )

  const course = allCourses.find((c) => c.id === (finished?.courseId ?? running?.course_id))
  if (finished && course)
    return (
      <Layout
        title="Aula concluída"
        course={course}
        leave="Ver Estudos"
        onLeave={() => void navigate('/estudos')}
      >
        <Done
          key={finished.lessonId}
          finished={finished}
          course={course}
          studies={studies}
          onUndo={() => {
            finished.undo()
            setFinished(null)
          }}
          onNext={(lesson) => {
            setFinished(null)
            start(course, lesson)
          }}
        />
      </Layout>
    )
  if (!running || !course)
    return (
      <Pane className="md:p-10!">
        <EmptyState
          tone="accent"
          icon={<IconStudy size={24} />}
          title="Nenhum estudo em andamento"
          description="Escolha a aula em Estudos e toque em Estudar agora."
          actions={<Button onClick={() => void navigate('/estudos')}>Ver Estudos</Button>}
        />
      </Pane>
    )
  return <Running key={running.id} {...{ session: running, course, studies, navigate, setFinished }} />
}

function Layout({
  title,
  course,
  leave,
  onLeave,
  children,
  aside,
}: {
  title: string
  course: Course
  leave: string
  onLeave: () => void
  children: React.ReactNode
  aside?: React.ReactNode
}) {
  return (
    <>
      <div className="flex items-center gap-3 px-1">
        <h1 className="m-0 min-w-0 flex-1 font-display text-[28px] leading-[1.05] font-semibold tracking-[-0.025em] md:text-[36px]">
          {title}{' '}
          <span className="font-medium break-words text-fg-3 max-md:block max-md:text-[15px] max-md:leading-normal max-md:tracking-normal">
            {course.name}
          </span>
        </h1>
        <Button variant="glass" onClick={onLeave}>
          {leave}
        </Button>
      </div>
      {aside ? (
        <div className="grid items-stretch gap-3.5 md:gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]">
          {children}
          <div className="flex min-w-0 flex-col gap-3.5 md:gap-5">{aside}</div>
        </div>
      ) : (
        children
      )}
    </>
  )
}

function Running({
  session,
  course,
  studies,
  navigate,
  setFinished,
}: {
  session: StudySession
  course: Course
  studies: Studies
  navigate: NavigateFunction
  setFinished: (finished: Finished) => void
}) {
  const { pause, resume, adjust, complete, stop } = useStudyMutations()
  const doubt = useRef<DoubtHandle>(null)
  // Pausou ou disse que foi isso mesmo: não pergunta de novo.
  const [trusted, setTrusted] = useState(false)
  const lesson = course.lessons.find((l) => l.id === session.lesson_id)
  const at = lesson ? moduleAt(course, lesson) : undefined
  const paused = session.paused_at !== null
  const leave = () => {
    doubt.current?.flush()
    void navigate('/estudos')
  }
  const now = useNow()
  const forgotten = !trusted && !paused && studiedMs(session, now.getTime()) > LONG_MS

  return (
    <Layout
      title="Estudando"
      course={course}
      leave="Sair"
      onLeave={leave}
      aside={
        <>
          {at ? (
            <Pane aria-label={at.module.name ? 'Este módulo' : 'Aulas'} className="xl:min-h-0 xl:flex-1">
              <Head title={at.module.name ? 'Este módulo' : 'Aulas'}>
                <span className="ml-auto text-[13px] text-fg-3">
                  {at.module.done} de {at.module.lessons.length}
                </span>
              </Head>
              <Steps steps={lessonSteps(at.module.lessons, lesson?.id)} />
              <LessonList lessons={at.module.lessons} current={lesson?.id} />
            </Pane>
          ) : null}
          <DoubtPane ref={doubt} course={course} lesson={lesson} />
        </>
      }
    >
      <Pane aria-label="Cronômetro" className="items-center gap-[22px] text-center md:px-[26px] md:py-[30px]">
        <div>
          <p className="m-0 font-display text-[24px] leading-[1.15] font-semibold tracking-[-0.025em] break-words md:text-[26px]">
            {lesson?.title ?? 'Estudo livre'}
          </p>
          {at?.module.name ? (
            <p className="m-0 mt-1.5 text-[15px] text-fg-2">
              Módulo {at.index}, {at.module.name}
            </p>
          ) : null}
        </div>
        {forgotten ? (
          <Forgotten
            usual={averageLessonMs(studies.sessions, course.id)}
            ms={studiedMs(session, now.getTime())}
            onAdjust={(minutes) => {
              setTrusted(true)
              adjust(session, minutes)
            }}
            onTrust={() => setTrusted(true)}
          />
        ) : (
          <>
            <Clock session={session} />
            <SlideButton
              className="max-w-[420px]"
              onDone={() => {
                doubt.current?.flush()
                if (!lesson) {
                  stop(session)
                  void navigate('/estudos')
                  return
                }
                setFinished({ courseId: course.id, lessonId: lesson.id, ...complete(session, course) })
              }}
            >
              {lesson ? 'Deslize para concluir' : 'Deslize para encerrar'}
            </SlideButton>
            <div className="flex flex-wrap justify-center gap-2.5">
              <Button variant="glass" onClick={() => (paused ? resume(session) : pause(session))}>
                {paused ? <IconPlay /> : <IconPause />}
                {paused ? 'Continuar' : 'Pausar'}
              </Button>
              {lesson ? (
                <Button
                  variant="glass"
                  onClick={() => {
                    stop(session)
                    leave()
                  }}
                >
                  Parar por hoje
                </Button>
              ) : null}
            </div>
          </>
        )}
      </Pane>
    </Layout>
  )
}

/** Um traço por minuto, até uma hora. */
function Ring({ lit, children }: { lit: number; children: React.ReactNode }) {
  return (
    <div className="relative grid aspect-square w-[min(330px,74vw)] place-items-center">
      <svg viewBox="0 0 300 300" aria-hidden="true" className="absolute inset-0 size-full">
        {Array.from({ length: TICKS }, (_, i) => {
          const angle = (i / TICKS) * Math.PI * 2 - Math.PI / 2
          const [x, y] = [Math.cos(angle), Math.sin(angle)]
          return (
            <line
              key={i}
              x1={(150 + 128 * x).toFixed(1)}
              y1={(150 + 128 * y).toFixed(1)}
              x2={(150 + 145 * x).toFixed(1)}
              y2={(150 + 145 * y).toFixed(1)}
              strokeWidth="2.6"
              strokeLinecap="round"
              className={i < lit ? 'stroke-lume' : 'stroke-tick'}
            />
          )
        })}
      </svg>
      <div className="relative flex flex-col items-center gap-3">{children}</div>
    </div>
  )
}

/** Só este pedaço redesenha a cada segundo. */
function Clock({ session }: { session: StudySession }) {
  const now = useNow(1000)
  const ms = studiedMs(session, now.getTime())
  const text = timer(ms)
  return (
    <Ring lit={Math.min(TICKS, Math.floor(ms / MINUTE))}>
      <Led text={text} label={`${hours(ms)} de estudo`} className={text.length > 5 ? 'h-12' : 'h-[62px]'} />
      <span role="status" className="text-[15px] text-fg-2">
        {session.paused_at ? 'em pausa' : 'contando'}
      </span>
    </Ring>
  )
}

/** Passou de três horas sem pausa: provavelmente o cronômetro ficou ligado. */
function Forgotten({
  ms,
  usual,
  onAdjust,
  onTrust,
}: {
  ms: number
  usual: number | null
  onAdjust: (minutes: number) => void
  onTrust: () => void
}) {
  const [minutes, setMinutes] = useState(String(Math.round((usual ?? 60 * MINUTE) / MINUTE)))
  const [error, setError] = useState('')
  const most = Math.floor(ms / MINUTE)
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const value = Number(minutes)
        if (!Number.isInteger(value) || value < 1 || value > most) setError(`De 1 a ${most} minutos`)
        else onAdjust(value)
      }}
      className="flex w-full max-w-[420px] flex-1 flex-col items-center justify-center gap-5"
    >
      <Led text={timer(ms)} label={hours(ms)} className="h-12" />
      <p className="m-0 text-[15px] leading-normal text-balance text-fg-2">
        O cronômetro está ligado há <strong className="font-semibold text-fg-1">{hours(ms)}</strong>. Se ficou
        ligado sem querer, diga quanto você estudou.
      </p>
      <Input
        label="Minutos de estudo"
        inputMode="numeric"
        value={minutes}
        error={error}
        className="w-full text-left"
        onChange={(event) => {
          setMinutes(event.target.value.replace(/\D/g, ''))
          setError('')
        }}
      />
      <div className="flex flex-wrap justify-center gap-2.5">
        <Button type="submit">Usar este tempo</Button>
        <Button variant="glass" onClick={onTrust}>
          Estudei tudo isso
        </Button>
      </div>
    </form>
  )
}

function LessonList({ lessons, current }: { lessons: Lesson[]; current: string | undefined }) {
  return (
    <div
      role="region"
      aria-label="Lista de aulas"
      // A lista rola quando o módulo é comprido: precisa receber o foco do teclado.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className="max-h-[420px] overflow-y-auto rounded-item focus-visible:shadow-focus"
    >
      <ol className="m-0 list-none p-0">
        {lessons.map((lesson) => {
          const now = lesson.id === current
          const done = lesson.done_at !== null
          return (
            <li
              key={lesson.id}
              aria-current={now ? 'step' : undefined}
              className="flex min-h-[52px] items-center gap-3 border-t border-divider py-2 text-[14.5px] first:border-t-0"
            >
              <Dot done={done} now={now} />
              <span className={cn('min-w-0 break-words', now ? 'font-semibold' : done && 'text-fg-3')}>
                {lesson.title}
                {done ? <span className="sr-only"> (feita)</span> : null}
              </span>
              {now ? <span className="ml-auto text-[13px] text-lume">agora</span> : null}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** Dúvida escrita e não guardada também entra ao sair ou concluir. */
function DoubtPane({
  course,
  lesson,
  ref,
}: {
  course: Course
  lesson: Lesson | undefined
  ref: RefObject<DoubtHandle | null>
}) {
  const save = useDoubt()
  const [text, setText] = useState('')
  const flush = () => {
    if (!text.trim()) return
    save(course, lesson, text)
    setText('')
  }
  useImperativeHandle(ref, () => ({ flush }))
  return (
    <Pane aria-label="Anotar uma dúvida">
      <Head title="Anotar uma dúvida" />
      <textarea
        aria-label="Dúvida"
        rows={3}
        value={text}
        placeholder={`Fica ligada a este curso, nas suas anotações`}
        onChange={(event) => setText(event.target.value)}
        className={cn(fieldClass, 'min-h-[92px] resize-none py-3 leading-normal max-md:text-[16px]')}
      />
      {text.trim() ? (
        <Button variant="glass" className="self-start" onClick={flush}>
          Guardar dúvida
        </Button>
      ) : null}
    </Pane>
  )
}

function Done({
  finished,
  course,
  studies,
  onUndo,
  onNext,
}: {
  finished: Finished
  course: Course
  studies: Studies
  onUndo: () => void
  onNext: (lesson: Lesson) => void
}) {
  const navigate = useNavigate()
  const lesson = course.lessons.find((l) => l.id === finished.lessonId)
  const at = lesson ? moduleAt(course, lesson) : undefined
  const next = nextLesson(course)
  const [done, total] = at ? [at.module.done, at.module.lessons.length] : [0, 0]
  const score = `${done}/${total}`
  const named = Boolean(at?.module.name)
  const title = isFinished(course)
    ? 'Curso concluído.'
    : named && done === total
      ? 'Módulo inteiro feito.'
      : 'Mais uma feita.'
  return (
    <Pane aria-label="Resultado" className="items-center gap-5 py-7 text-center md:py-10">
      <Ring lit={TICKS}>
        <Led
          text={score}
          label={`${done} de ${lessonsOf(total)}`}
          className={score.length > 5 ? 'h-10' : score.length > 3 ? 'h-14' : 'h-[74px]'}
        />
        <span aria-hidden="true" className="text-[15px] text-fg-2">
          {named ? 'aulas do módulo' : 'aulas'}
        </span>
      </Ring>
      <p
        role="status"
        className="m-0 font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] md:text-[32px]"
      >
        {title}
      </p>
      <dl className="m-0 grid w-full max-w-[460px] grid-cols-3 gap-2.5">
        <Gain value={`+${hours(finished.ms)}`} label="nesta aula" />
        <Gain value={hours(studies.week.studied)} label="na semana" />
        <Gain
          value={days(studies.year.current)}
          label={studies.year.current === 1 ? 'seguido' : 'seguidos'}
        />
      </dl>
      {next ? (
        <p className="m-0 text-[14.5px] text-fg-2">
          A seguir: <strong className="font-semibold text-fg-1">{next.title}</strong>
        </p>
      ) : null}
      <div className="flex flex-wrap justify-center gap-2.5">
        {next ? (
          <Button onClick={() => onNext(next)}>
            <IconPlay />
            Próxima aula
          </Button>
        ) : null}
        <Button variant={next ? 'glass' : 'primary'} onClick={() => void navigate('/estudos')}>
          Encerrar
        </Button>
      </div>
      <Button variant="text" size="sm" onClick={onUndo}>
        Desfazer
      </Button>
    </Pane>
  )
}

const Gain = ({ value, label }: { value: string; label: string }) => (
  <div className="flex flex-col-reverse justify-end gap-0.5 rounded-[18px] bg-fill px-2 py-3.5 text-[13px] text-fg-2 inset-ring inset-ring-line">
    <dt>{label}</dt>
    <dd className="m-0 text-fg-1">
      <Big className="text-[19px] md:text-[22px]">{value}</Big>
    </dd>
  </div>
)
