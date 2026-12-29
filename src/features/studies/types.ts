import { type Tables } from '@/lib/database.types'

/** Uma aula. Aulas seguidas com o mesmo `module` formam um módulo; "" é curso sem módulos. */
export type Lesson = {
  id: string
  module: string
  title: string
  done_at: string | null
  /** Já estava feita quando o curso entrou no app: conta no progresso, não no ritmo. */
  prior?: boolean
}

export type CourseKind = 'online' | 'live' | 'college' | 'book' | 'other'
export type CourseArt = 'livros' | 'blocos' | 'fone' | 'banco'

export type Course = Omit<Tables<'study_courses'>, 'lessons' | 'kind' | 'art'> & {
  lessons: Lesson[]
  kind: CourseKind
  art: CourseArt
}
export type StudySession = Tables<'study_sessions'>

/** Um bloco de estudo: a ocorrência de um evento do calendário ligado a um curso. */
export type Block = {
  key: string
  courseId: string
  day: string
  startsAt: number
  endsAt: number
  /** Onde abrir no calendário. */
  path: string
}

export const KIND_LABELS: Record<CourseKind, string> = {
  online: 'Curso online',
  live: 'Aulas ao vivo',
  college: 'Faculdade',
  book: 'Livro',
  other: 'Outro',
}
