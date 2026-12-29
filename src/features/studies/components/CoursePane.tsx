import { Art, IconCheck, IconPlus, Pane, Steps } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type Studies } from '../hooks'
import { roughHours } from '../labels'
import { doneCount } from '../logic'
import { type Course, KIND_LABELS } from '../types'
import { ARTS } from './art'
import { courseFoot, courseMs, courseSteps } from './course-view'
import { Big } from './parts'

export function PaceText({ foot }: { foot: ReturnType<typeof courseFoot> }) {
  if (foot.tone === 'done')
    return (
      <span className="inline-flex items-center gap-1.5 font-semibold text-success">
        <IconCheck size={13} />
        {foot.pace}
      </span>
    )
  if (foot.tone === 'idle') return <span className="font-semibold text-warning-fg">! {foot.pace}</span>
  return <span className="text-fg-2">{foot.pace}</span>
}

export function CoursePane({
  course,
  studies,
  onOpen,
  className,
}: {
  course: Course
  studies: Studies
  onOpen: () => void
  className: string
}) {
  const foot = courseFoot(course, studies)
  const ms = courseMs(studies.sessions, course.id)
  return (
    <Pane as="article" className={cn('gap-3.5 has-[button:hover]:brightness-110', className)}>
      <Art src={ARTS[course.art].src} size={84} className="absolute top-3.5 right-3.5" />
      <div className="flex min-h-[62px] flex-col gap-0.5 pr-[92px]">
        <h3 className="m-0 font-display text-[18px] leading-tight font-semibold tracking-[-0.02em]">
          <button
            type="button"
            onClick={onOpen}
            className="cursor-pointer border-0 bg-transparent p-0 text-left text-fg-1 after:absolute after:inset-0 after:rounded-panel focus-visible:after:shadow-focus"
          >
            <span className="line-clamp-2 break-words">{course.name}</span>
          </button>
        </h3>
        <span className="text-[13px] text-fg-3">
          {KIND_LABELS[course.kind]}
          {ms ? ` · ${roughHours(ms)}` : ''}
        </span>
      </div>
      {course.lessons.length ? (
        <>
          <p className="m-0">
            <Big className="text-[38px]" of={`de ${course.lessons.length} aulas`}>
              {doneCount(course)}
            </Big>
          </p>
          <Steps steps={courseSteps(course)} />
        </>
      ) : (
        <p className="m-0 text-[14px] text-fg-2">
          Sem lista de aulas. Dá para estudar mesmo assim, ou colar a lista para ver o progresso.
        </p>
      )}
      <div className="mt-auto flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-divider pt-3 text-[13px]">
        <PaceText foot={foot} />
        {foot.ahead ? <span className="text-fg-3">{foot.ahead}</span> : null}
      </div>
    </Pane>
  )
}

/** Fecha a fileira quando sobra lugar: o próximo curso entra por aqui. */
export function AddCourse({ onClick, className }: { onClick: () => void; className: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex min-h-[120px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-panel border border-dashed border-line-strong bg-transparent p-5 text-center text-fg-1 hover:bg-hover focus-visible:shadow-focus',
        className,
      )}
    >
      <span className="flex items-center gap-2 font-display text-widget">
        <IconPlus size={16} />
        Outro curso
      </span>
      <span className="text-[13px] text-fg-3">Cole a lista de aulas de uma vez</span>
    </button>
  )
}
