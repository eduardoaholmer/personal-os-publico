import { type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'

import { Art, Button, EmptyState, IconPlay, IconPlus, IconStudy, Pane, Steps } from '@/components/ui'
import { cn } from '@/lib/cn'
import { addDays } from '@/lib/dates'

import { type Studies, useStartStudy } from '../hooks'
import { blockDay, capital, clockOf, hours } from '../labels'
import { averageLessonMs, moduleAt, type Next, studiedMs } from '../logic'
import { type Block, type Course } from '../types'
import { ARTS } from './art'
import { lessonSteps } from './course-view'
import { Head } from './parts'

const SHOWN_BLOCKS = 3
/** Espaço da figura, que fica no canto de cima. A largura vai em rem: em px, a regra perde para a de `md:`. */
const clear = 'min-[86.9375rem]:pr-[215px] md:pr-[150px]'
/** Bloco de daqui a mais de duas semanas ainda não é assunto. */
const SOON_DAYS = 14

/** O que fazer agora: a próxima aula, o estudo em andamento ou, sem nada pela frente, um curso novo. */
export function Hero({
  studies,
  next,
  onSwap,
  onBlock,
  onNew,
}: {
  studies: Studies
  next: Next | undefined
  onSwap: () => void
  onBlock: () => void
  onNew: () => void
}) {
  const start = useStartStudy()
  if (studies.running) return <Running studies={studies} />
  if (!next)
    return (
      <Shell art="livros">
        <EmptyState
          icon={<IconStudy size={24} />}
          title="Nada pela frente"
          description="Todas as aulas dos seus cursos estão feitas. Quando começar outro, ele aparece aqui."
          actions={
            <Button onClick={onNew}>
              <IconPlus size={16} />
              Novo curso
            </Button>
          }
        />
      </Shell>
    )

  const { course, lesson, block } = next
  const { sessions, timeZone, today, now } = studies
  const at = lesson ? moduleAt(course, lesson) : undefined
  const named = Boolean(at?.module.name)
  const average = averageLessonMs(sessions, course.id)
  const pending = studies.courses.some(
    (c) => c.id !== course.id || c.lessons.filter((l) => !l.done_at).length > 1,
  )
  return (
    <Shell art={course.art}>
      <div className={cn('flex flex-col gap-4 pr-[92px]', clear)}>
        <Head title={lesson ? 'Próxima aula' : 'Estudo livre'}>
          {block ? (
            <span className="text-[13px] text-fg-3">
              {block.startsAt <= now.getTime()
                ? 'agora'
                : `${blockDay(block.day, today)}, ${clockOf(block.startsAt, timeZone)}`}
            </span>
          ) : null}
        </Head>
        <Title>{lesson?.title ?? course.name}</Title>
      </div>
      <p className={cn('m-0 text-[15px] leading-normal text-fg-2', clear)}>
        {lesson ? course.name : 'Este curso ainda não tem lista de aulas.'}
        {named && at ? ` · módulo ${at.index}, ${at.module.name}` : ''}
        {average ? (
          <span className="block text-[13px] text-fg-3">
            Suas aulas aqui levam {hours(average)}, em média
          </span>
        ) : null}
      </p>
      {lesson && at ? (
        <div className="flex max-w-[430px] flex-col gap-2 min-[86.9375rem]:max-w-[370px]">
          <Steps steps={lessonSteps(at.module.lessons, lesson.id)} />
          <p className="m-0 text-[13px] text-fg-2">
            <strong className="font-semibold text-fg-1">
              {at.module.done} de {at.module.lessons.length}
            </strong>{' '}
            {named ? 'aulas do módulo' : 'aulas'}
          </p>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2.5">
        <Button onClick={() => start(course, lesson)}>
          <IconPlay />
          Estudar agora
        </Button>
        {pending ? (
          <Button variant="glass" onClick={onSwap}>
            Trocar aula
          </Button>
        ) : null}
      </div>
      <Blocks studies={studies} onBlock={onBlock} />
    </Shell>
  )
}

function Shell({ art, children }: { art: Course['art']; children: ReactNode }) {
  return (
    <Pane aria-label="O que estudar" className="overflow-hidden md:min-h-[380px] md:p-[26px] xl:col-span-7">
      <Art
        src={ARTS[art].src}
        size={236}
        className="absolute top-2 right-1.5 size-[104px] md:top-5 md:right-3.5 md:size-[160px] min-[86.9375rem]:size-[226px]"
      />
      {children}
    </Pane>
  )
}

/** Nome comprido encolhe em vez de virar um bloco de cinco linhas. */
const Title = ({ children }: { children: string }) => (
  <p
    className={cn(
      'm-0 line-clamp-4 pb-[0.12em] font-display leading-[1.06] font-semibold tracking-[-0.035em] break-words',
      children.length <= 26
        ? 'max-w-[8.4em] text-[30px] md:text-[38px] min-[86.9375rem]:text-[44px]'
        : children.length <= 60
          ? 'max-w-[14em] text-[24px] md:text-[30px]'
          : 'text-[20px] md:text-[24px]',
    )}
  >
    {children}
  </p>
)

function Running({ studies }: { studies: Studies }) {
  const navigate = useNavigate()
  const { running, allCourses, now } = studies
  const course = allCourses.find((c) => c.id === running?.course_id)
  if (!running || !course) return null
  const lesson = course.lessons.find((l) => l.id === running.lesson_id)
  return (
    <Shell art={course.art}>
      <div className={cn('flex flex-col gap-4 pr-[92px]', clear)}>
        <Head title={running.paused_at ? 'Estudo em pausa' : 'Estudando agora'}>
          <span className="text-[13px] font-semibold text-lume tabular">
            {hours(studiedMs(running, now.getTime()))}
          </span>
        </Head>
        <Title>{lesson?.title ?? course.name}</Title>
      </div>
      {lesson ? <p className={cn('m-0 text-[15px] text-fg-2', clear)}>{course.name}</p> : null}
      <div>
        <Button onClick={() => void navigate('/estudos/andamento')}>
          <IconPlay />
          Voltar para a aula
        </Button>
      </div>
    </Shell>
  )
}

const tile =
  'flex min-h-[74px] flex-col justify-center gap-[3px] rounded-card px-3.5 py-3 text-[13px] text-fg-1'
/** No celular o nome vem em cima, e a hora e a duração ficam na mesma linha. */
const inRow = 'max-md:min-h-0 max-md:flex-row max-md:flex-wrap max-md:justify-start max-md:gap-x-2.5'

/** Os próximos blocos de estudo: eventos do calendário ligados a um curso. */
function Blocks({ studies, onBlock }: { studies: Studies; onBlock: () => void }) {
  const { ahead, today, allCourses } = studies
  const soon = ahead.filter((block) => block.day <= addDays(today, SOON_DAYS)).slice(0, SHOWN_BLOCKS)
  return (
    <ul
      aria-label="Próximos blocos de estudo"
      className="m-0 mt-auto grid list-none gap-2.5 p-0 md:grid-cols-3"
    >
      {soon.map((block, i) => (
        <li key={block.key}>
          <BlockTile
            block={block}
            studies={studies}
            name={allCourses.find((course) => course.id === block.courseId)?.name ?? ''}
            lit={i === 0 && block.day === today}
          />
        </li>
      ))}
      {soon.length < SHOWN_BLOCKS ? (
        <li>
          <button
            type="button"
            onClick={onBlock}
            className={cn(
              tile,
              'size-full cursor-pointer items-start border border-dashed border-line-strong bg-transparent text-left hover:bg-hover focus-visible:shadow-focus',
            )}
          >
            <span className="flex items-center gap-2 text-[14px] font-semibold">
              <IconPlus size={15} />
              Marcar bloco
            </span>
            <span className="text-fg-3">Vai para o seu calendário</span>
          </button>
        </li>
      ) : null}
    </ul>
  )
}

function BlockTile({
  block,
  studies,
  name,
  lit,
}: {
  block: Block
  studies: Studies
  name: string
  lit: boolean
}) {
  const { today, timeZone, now } = studies
  const going = block.startsAt <= now.getTime()
  return (
    <Link
      to={block.path}
      className={cn(
        tile,
        inRow,
        'h-full no-underline focus-visible:shadow-focus',
        lit
          ? 'bg-lume-dim inset-ring inset-ring-lume-line'
          : 'bg-fill inset-ring inset-ring-line hover:bg-hover',
      )}
    >
      <span className={lit ? 'font-semibold text-lume' : 'text-fg-2'}>
        {going
          ? `Agora, até ${clockOf(block.endsAt, timeZone)}`
          : `${capital(blockDay(block.day, today))}, ${clockOf(block.startsAt, timeZone)}`}
      </span>
      <strong className="truncate text-[14px] font-semibold max-md:order-first max-md:basis-full">
        {name}
      </strong>
      <span className="text-fg-3">bloco de {hours(block.endsAt - block.startsAt)}</span>
    </Link>
  )
}
