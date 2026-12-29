import { useId, useMemo, useState } from 'react'

import { Art, fieldClass, FormSheet, Input, Select, toast } from '@/components/ui'
import { useActiveWorkspaces, useWorkspaceFilter } from '@/features/workspaces'
import { cn } from '@/lib/cn'

import { type Studies, useCourseMutations } from '../hooks'
import { lessonsOf } from '../labels'
import { modulesOf, startingAt } from '../logic'
import { lessonsText, MAX_LESSONS, parseLessons, reconcile } from '../parse'
import { type Course, type CourseArt, type CourseKind, KIND_LABELS, type Lesson } from '../types'
import { ARTS } from './art'

const SHOWN_MODULES = 8
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Criar e editar um curso. A lista de aulas é colada de uma vez, uma por linha. */
export function CourseForm({
  course,
  studies,
  onClose,
}: {
  course: Course | undefined
  studies: Studies
  onClose: (id?: string) => void
}) {
  const { create, set, remove } = useCourseMutations()
  const { active } = useActiveWorkspaces()
  const { workspace } = useWorkspaceFilter()
  const [name, setName] = useState(course?.name ?? '')
  const [kind, setKind] = useState<CourseKind>(course?.kind ?? 'online')
  const [art, setArt] = useState<CourseArt>(course?.art ?? 'livros')
  const [workspaceId, setWorkspaceId] = useState(course?.workspace_id ?? workspace?.id ?? active[0]?.id ?? '')
  const [before] = useState(course?.lessons ?? [])
  const [text, setText] = useState(() => lessonsText(before))
  const [startAt, setStartAt] = useState('0')
  const [error, setError] = useState('')
  const id = useId()

  const parsed = useMemo(() => parseLessons(text), [text])
  const lessons = useMemo(() => reconcile(before, parsed), [before, parsed])
  const modules = modulesOf(lessons)
  const named = modules.filter((module) => module.name)
  const kept = new Set(lessons.map((lesson) => lesson.id))
  const lost = before.filter((lesson) => lesson.done_at && !kept.has(lesson.id)).length

  function submit() {
    const title = name.trim()
    if (!title) {
      setError('Dê um nome ao curso')
      document.getElementById(`${id}-nome`)?.focus()
      return
    }
    const fields = { name: title, kind, art, workspace_id: workspaceId }
    if (course) {
      const changed = text !== lessonsText(before)
      set(course.id, { ...fields, ...(changed ? { lessons } : {}) })
      onClose(course.id)
      return
    }
    const start = lessons[Number(startAt)]
    const row: Lesson[] = start ? startingAt(lessons, start.id, new Date().toISOString()) : lessons
    create.mutate({
      id: crypto.randomUUID(),
      ...fields,
      lessons: row,
      position: Math.max(0, ...studies.allCourses.map((c) => c.position)) + 1,
    })
    toast({ message: 'Curso criado', detail: title, tone: 'success' })
    onClose()
  }

  return (
    <FormSheet
      title={course ? 'Editar curso' : 'Novo curso'}
      submit={course ? 'Salvar' : 'Criar curso'}
      onSubmit={submit}
      onClose={() => onClose(course?.id)}
      onDelete={
        course
          ? () => {
              remove(course)
              onClose()
            }
          : undefined
      }
    >
      <Input
        id={`${id}-nome`}
        label="Nome"
        value={name}
        maxLength={80}
        error={error}
        onChange={(event) => {
          setName(event.target.value)
          setError('')
        }}
      />
      <div className="grid grid-cols-2 gap-3">
        <Select label="Tipo" value={kind} onChange={(event) => setKind(event.target.value as CourseKind)}>
          {Object.entries(KIND_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Select label="Espaço" value={workspaceId} onChange={(event) => setWorkspaceId(event.target.value)}>
          {active.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </Select>
      </div>
      <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
        <legend className="mb-1.5 p-0 text-caption text-fg-2">Figura</legend>
        <div className="grid grid-cols-4 gap-2.5">
          {(Object.keys(ARTS) as CourseArt[]).map((key) => (
            <label
              key={key}
              className={cn(
                'grid cursor-pointer place-items-center rounded-card py-2 has-focus-visible:shadow-focus',
                art === key
                  ? 'bg-lume-dim inset-ring-2 inset-ring-lume'
                  : 'bg-field inset-ring inset-ring-line-field',
              )}
            >
              <input
                type="radio"
                name={`${id}-figura`}
                checked={art === key}
                onChange={() => setArt(key)}
                className="sr-only"
              />
              <Art src={ARTS[key].src} size={56} />
              <span className="sr-only">{ARTS[key].label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-aulas`} className="text-caption text-fg-2">
          Aulas, uma por linha
        </label>
        <textarea
          id={`${id}-aulas`}
          value={text}
          rows={8}
          spellCheck={false}
          placeholder={'# Repetição\nO laço while\nO laço for\n\n# Listas\nO que é uma lista'}
          aria-describedby={`${id}-dica ${id}-conta`}
          onChange={(event) => {
            setText(event.target.value)
            setStartAt('0')
          }}
          className={cn(fieldClass, 'min-h-[180px] resize-y py-3 leading-relaxed')}
        />
        <p id={`${id}-dica`} className="m-0 text-caption text-fg-3">
          Cole a lista como ela vem do site. Título de módulo começa com # ou termina com dois pontos; número
          e duração saem sozinhos.
        </p>
      </div>
      <div id={`${id}-conta`} aria-live="polite" className="flex flex-col gap-2 text-ui">
        {lessons.length ? (
          <p className="m-0 font-semibold">
            {named.length ? `${plural(named.length, 'módulo', 'módulos')}, ` : ''}
            {lessonsOf(lessons.length)}
          </p>
        ) : null}
        {parsed.length === MAX_LESSONS ? (
          <p className="m-0 text-caption text-warning-fg">! Só entram as primeiras {MAX_LESSONS} aulas.</p>
        ) : null}
        {lost ? (
          <p className="m-0 text-caption text-warning-fg">
            ! {lost === 1 ? 'Uma aula feita sai' : `${lost} aulas feitas saem`} da lista. O tempo estudado
            continua contando.
          </p>
        ) : null}
        {named.length ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-caption text-fg-2">
            {modules.slice(0, SHOWN_MODULES).map((module, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span className="truncate">{module.name || 'Sem módulo'}</span>
                <span className="shrink-0 text-fg-3 tabular">{lessonsOf(module.lessons.length)}</span>
              </li>
            ))}
            {modules.length > SHOWN_MODULES ? (
              <li className="text-fg-3">e mais {modules.length - SHOWN_MODULES}</li>
            ) : null}
          </ul>
        ) : null}
      </div>
      {!course && lessons.length > 1 ? (
        <Select
          label="Você está em qual aula?"
          hint="As anteriores já entram como feitas."
          value={startAt}
          onChange={(event) => setStartAt(event.target.value)}
        >
          {modules.map((module, m) => {
            const options = module.lessons.map((lesson) => {
              const i = lessons.indexOf(lesson)
              return (
                <option key={lesson.id} value={i}>
                  {i === 0 ? `No começo: ${lesson.title}` : lesson.title}
                </option>
              )
            })
            return module.name ? (
              <optgroup key={m} label={module.name}>
                {options}
              </optgroup>
            ) : (
              options
            )
          })}
        </Select>
      ) : null}
    </FormSheet>
  )
}
