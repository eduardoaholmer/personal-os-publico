import { createContext, type ReactNode } from 'react'

import { type CourseOption, type Task } from './types'

/**
 * Espaço no painel de detalhes para blocos de outros módulos (ex.: "Mencionada em" das
 * anotações), preenchido na camada do app para as features não se importarem em círculo.
 */
export const TaskDetailsExtras = createContext<((task: Task) => ReactNode) | null>(null)

/** Os cursos, para o campo "Curso" da tarefa e do evento. Também vêm da camada do app. */
export const CourseOptions = createContext<CourseOption[]>([])

/** Os que dá para escolher: arquivado só aparece onde já estava escolhido. */
export const coursesFor = (courses: CourseOption[], current: string | null | undefined) =>
  courses.filter((course) => !course.archived || course.id === current)
