import { useNavigate } from 'react-router'

import { Button, IconPlay, Steps } from '@/components/ui'
import {
  blockDay,
  clockOf,
  courseArts,
  hours,
  lessonSteps,
  moduleAt,
  studiedMs,
  type StudyOverview,
  useStartStudy,
} from '@/features/studies'

import { ArtBlock, Block, BlockError, RowsSkeleton } from './parts'

const capital = (text: string) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)

/** A próxima aula, ou a que está aberta, e se a semana fecha na meta. */
export function StudiesPane({ studies }: { studies: StudyOverview }) {
  const navigate = useNavigate()
  const start = useStartStudy()
  const { next, running, runningCourse, week, goalMs, now, today, timeZone, isError, refetch } = studies
  const course = runningCourse ?? next?.course
  if (!course)
    return (
      <Block title="Estudos" link={{ to: '/estudos', label: 'Ver' }}>
        {isError ? (
          <BlockError what="os estudos" onRetry={refetch} />
        ) : (
          <RowsSkeleton label="Carregando os estudos" />
        )}
      </Block>
    )

  const lesson = runningCourse ? course.lessons.find((l) => l.id === running?.lesson_id) : next?.lesson
  const at = lesson ? moduleAt(course, lesson) : undefined
  const block = runningCourse ? undefined : next?.block
  const when = running
    ? `${running.paused_at ? 'Em pausa' : 'Estudando'}, ${hours(studiedMs(running, now.getTime()))}`
    : block
      ? block.startsAt <= now.getTime()
        ? 'Agora'
        : `${capital(blockDay(block.day, today))}, ${clockOf(block.startsAt, timeZone)}`
      : 'Próxima aula'
  return (
    <ArtBlock
      title="Estudos"
      headline={lesson?.title ?? course.name}
      note={lesson ? `${when} · ${course.name}` : when}
      art={courseArts[course.art].src}
    >
      {at ? (
        <div className="mt-auto flex flex-col gap-2">
          <Steps steps={lessonSteps(at.module.lessons, lesson?.id)} />
          <p className="m-0 text-[13px] text-fg-3">
            {at.module.done} de {at.module.lessons.length} {at.module.name ? 'aulas do módulo' : 'aulas'}
          </p>
        </div>
      ) : null}
      <p className={at ? 'm-0 text-[13px] text-fg-2' : 'm-0 mt-auto text-[13px] text-fg-2'}>
        <strong className="font-display text-[26px] font-semibold tracking-[-0.02em] text-fg-1 tabular">
          {hours(week.studied)}
        </strong>
        {goalMs ? ` de ${hours(goalMs)}` : ''} na semana
        {week.ahead ? (
          <span className="block">
            {hours(week.closing)} com os blocos marcados
            {goalMs && week.closing >= goalMs ? (
              <>
                , <span className="text-success">✓ bate a meta</span>
              </>
            ) : null}
          </span>
        ) : null}
      </p>
      <Button
        variant="glass"
        onClick={() => (running ? void navigate('/estudos/andamento') : start(course, lesson))}
      >
        <IconPlay size={16} />
        {running ? 'Voltar para a aula' : 'Estudar agora'}
      </Button>
    </ArtBlock>
  )
}
