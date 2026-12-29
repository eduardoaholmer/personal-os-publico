import { useState } from 'react'
import { useNavigate } from 'react-router'

import { Art, Button, FormSheet, IconPlay, Input, Led, Sheet, SheetTitle, toast } from '@/components/ui'
import { useTaskMutations } from '@/features/tasks'
import { addDays } from '@/lib/dates'

import { type Studies, useCourseMutations, useStudyGoal } from '../hooks'
import { hours, hoursClock, lessonsOf } from '../labels'
import { doneCount, isFinished, MINUTE, nextLesson, type Choice } from '../logic'
import { type Course } from '../types'
import { ARTS } from './art'

const STEP = 30
const [LEAST, MOST] = [STEP, 60 * 60]

/** Meta da semana, em passos de meia hora. */
export function GoalSheet({ studies, onClose }: { studies: Studies; onClose: () => void }) {
  const save = useStudyGoal()
  const had = studies.goalMs !== null
  const [minutes, setMinutes] = useState((studies.goalMs ?? 5 * 60 * MINUTE) / MINUTE)
  const move = (by: number) => setMinutes((now) => Math.min(MOST, Math.max(LEAST, now + by)))
  return (
    <FormSheet
      title="Meta da semana"
      submit="Salvar"
      onClose={onClose}
      onSubmit={() => {
        save(minutes)
        onClose()
      }}
    >
      <p className="m-0 text-ui text-fg-2">
        Quanto você quer estudar por semana, somando todos os cursos e espaços.
      </p>
      <div className="flex items-center justify-center gap-6 py-6">
        <Button
          variant="glass"
          className="size-14 px-0 text-[22px]"
          aria-label="Meia hora a menos"
          disabled={minutes <= LEAST}
          onClick={() => move(-STEP)}
        >
          −
        </Button>
        <span role="status" className="flex min-w-[150px] flex-col items-center gap-3">
          <Led text={hoursClock(minutes * MINUTE)} className="h-14" />
          <span className="text-ui text-fg-2">{hours(minutes * MINUTE)} por semana</span>
        </span>
        <Button
          variant="glass"
          className="size-14 px-0 text-[22px]"
          aria-label="Meia hora a mais"
          disabled={minutes >= MOST}
          onClick={() => move(STEP)}
        >
          +
        </Button>
      </div>
      {had ? (
        <Button
          variant="text"
          className="self-center"
          onClick={() => {
            save(null)
            onClose()
          }}
        >
          Ficar sem meta
        </Button>
      ) : null}
    </FormSheet>
  )
}

/** Prova ou entrega: uma tarefa com prazo, ligada ao curso. */
export function ExamSheet({
  course,
  today,
  onClose,
}: {
  course: Course
  today: string
  onClose: () => void
}) {
  const { create } = useTaskMutations()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [day, setDay] = useState(addDays(today, 7))
  const [errors, setErrors] = useState<{ title?: string; day?: string }>({})
  function submit() {
    const found = {
      ...(title.trim() ? {} : { title: 'Diga o que é, como "Prova 1"' }),
      ...(/^\d{4}-\d{2}-\d{2}$/.test(day) ? {} : { day: 'Escolha a data' }),
    }
    setErrors(found)
    if (Object.keys(found).length) return
    const id = crypto.randomUUID()
    create.mutate({
      id,
      workspace_id: course.workspace_id,
      course_id: course.id,
      title: title.trim(),
      due_at: `${day}T00:00:00.000Z`,
      has_time: false,
    })
    toast({
      message: 'Entrou nas suas tarefas',
      detail: title.trim(),
      tone: 'success',
      action: { label: 'Abrir', onClick: () => void navigate(`/tarefas?tarefa=${id}`) },
    })
    onClose()
  }
  return (
    <FormSheet title="Prova ou entrega" submit="Adicionar" onSubmit={submit} onClose={onClose}>
      <p className="m-0 text-ui text-fg-2">
        {course.name}. Vira uma tarefa com prazo e aparece no calendário.
      </p>
      <Input
        label="O que é"
        placeholder="Prova 1"
        value={title}
        maxLength={200}
        error={errors.title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <Input
        label="Data"
        type="date"
        value={day}
        error={errors.day}
        onChange={(event) => setDay(event.target.value)}
      />
    </FormSheet>
  )
}

/** Trocar a aula da vez: a próxima de cada curso ou outra qualquer. */
export function SwapSheet({
  studies,
  onPick,
  onClose,
}: {
  studies: Studies
  onPick: (choice: Choice) => void
  onClose: () => void
}) {
  const courses = studies.courses.filter((course) => !isFinished(course))
  return (
    <Sheet open onClose={onClose} label="Trocar aula">
      <div className="flex min-h-0 w-full flex-1 flex-col gap-5 overflow-y-auto p-5 glass-strong md:rounded-widget">
        <SheetTitle onClose={onClose}>Trocar aula</SheetTitle>
        {courses.map((course) => {
          const next = nextLesson(course)
          const others = course.lessons.filter((lesson) => !lesson.done_at && lesson !== next)
          const pick = (lessonId: string) => {
            onPick({ courseId: course.id, lessonId })
            onClose()
          }
          return (
            <section
              key={course.id}
              aria-label={course.name}
              className="flex flex-col gap-2 border-t border-divider pt-4 first-of-type:border-t-0 first-of-type:pt-0"
            >
              <h3 className="m-0 text-[13px] font-medium text-fg-3">{course.name}</h3>
              <button
                type="button"
                onClick={() => pick(next?.id ?? '')}
                className="flex min-h-14 cursor-pointer items-center gap-3 rounded-card border-0 bg-fill px-3.5 py-2.5 text-left text-[15px] font-semibold text-fg-1 inset-ring inset-ring-line hover:bg-hover focus-visible:shadow-focus"
              >
                <IconPlay size={16} className="shrink-0 text-lume" />
                <span className="min-w-0 break-words">{next?.title ?? 'Estudo livre'}</span>
              </button>
              {others.length ? (
                <details>
                  <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-item px-2 text-[13.5px] font-medium text-link focus-visible:shadow-focus [&::-webkit-details-marker]:hidden">
                    {others.length === 1 ? 'Mais uma aula' : `Outras ${others.length} aulas`}
                  </summary>
                  <ul className="m-0 list-none p-0">
                    {others.map((lesson) => (
                      <li key={lesson.id}>
                        <button
                          type="button"
                          onClick={() => pick(lesson.id)}
                          className="min-h-11 w-full cursor-pointer rounded-item border-0 bg-transparent px-2 py-1.5 text-left text-[14px] break-words text-fg-1 hover:bg-hover focus-visible:shadow-focus"
                        >
                          {lesson.title}
                          {lesson.module ? (
                            <span className="block text-[13px] text-fg-3">{lesson.module}</span>
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </section>
          )
        })}
      </div>
    </Sheet>
  )
}

/** Cursos fora da tela principal. O tempo estudado neles continua no ano. */
export function ArchivedSheet({
  studies,
  onOpen,
  onClose,
}: {
  studies: Studies
  onOpen: (id: string) => void
  onClose: () => void
}) {
  const { set } = useCourseMutations()
  return (
    <Sheet open onClose={onClose} label="Cursos arquivados">
      <div className="flex min-h-0 w-full flex-1 flex-col gap-5 overflow-y-auto p-5 glass-strong md:rounded-widget">
        <SheetTitle onClose={onClose}>Cursos arquivados</SheetTitle>
        {studies.archived.length ? (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {studies.archived.map((course) => (
              <li
                key={course.id}
                className="flex items-center gap-1 rounded-card bg-fill inset-ring inset-ring-line"
              >
                <button
                  type="button"
                  onClick={() => onOpen(course.id)}
                  className="flex min-h-16 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-card border-0 bg-transparent px-3 py-2 text-left text-fg-1 focus-visible:shadow-focus"
                >
                  <Art src={ARTS[course.art].src} size={40} />
                  <span className="min-w-0">
                    <span className="block truncate text-[14.5px] font-semibold">{course.name}</span>
                    <span className="block text-[13px] text-fg-3">
                      {doneCount(course)} de {lessonsOf(course.lessons.length)}
                    </span>
                  </span>
                </button>
                <Button
                  variant="text"
                  size="sm"
                  aria-label={`Tirar do arquivo: ${course.name}`}
                  onClick={() => set(course.id, { archived_at: null })}
                >
                  Voltar
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-ui text-fg-3">Nenhum curso arquivado neste espaço.</p>
        )}
      </div>
    </Sheet>
  )
}
