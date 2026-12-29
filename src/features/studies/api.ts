import { type Json } from '@/lib/database.types'
import { fetchAll } from '@/lib/fetch-all'
import { getSupabase } from '@/lib/supabase'
import { overlay, queueInsert, queueUpdate } from '@/lib/sync/outbox'

import { type Course, type StudySession } from './types'

export const coursesKey = ['study_courses'] as const
export const sessionsKey = ['study_sessions'] as const

/** Com os arquivados e os apagados: o tempo estudado neles continua contando no ano. */
export async function fetchCourses(): Promise<Course[]> {
  const { data, error } = await getSupabase().from('study_courses').select('*')
  if (error) throw error
  const rows = await overlay('study_courses', data as unknown as Course[], (payload) =>
    newCourseRow(payload as NewCourse),
  )
  return rows.sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
}

/** Todas: o ano, a sequência e o tempo de cada curso saem daqui. */
export async function fetchStudySessions(): Promise<StudySession[]> {
  const data = await fetchAll<StudySession>((from, to) =>
    getSupabase()
      .from('study_sessions')
      .select('*')
      .is('deleted_at', null)
      .order('started_at', { ascending: false })
      .order('id')
      .range(from, to),
  )
  const rows = await overlay('study_sessions', data, (payload) => newSessionRow(payload as NewSession))
  return rows.filter((s) => !s.deleted_at)
}

export type CourseFields = Pick<Course, 'workspace_id' | 'name' | 'kind' | 'art' | 'lessons'>
export type NewCourse = CourseFields & Pick<Course, 'id' | 'position'>
export type CoursePatch = Partial<CourseFields & Pick<Course, 'position' | 'archived_at' | 'deleted_at'>>
export type NewSession = Pick<StudySession, 'id' | 'course_id' | 'lesson_id' | 'started_at'>
export type SessionPatch = Partial<
  Pick<StudySession, 'paused_at' | 'paused_ms' | 'finished_at' | 'completed' | 'deleted_at'>
>

const stamps = () => {
  const now = new Date().toISOString()
  return { user_id: '', deleted_at: null, created_at: now, updated_at: now }
}

/** Os registros completos como o banco os criaria. Servem à tela otimista. */
export const newCourseRow = (course: NewCourse): Course => ({ ...stamps(), archived_at: null, ...course })
export const newSessionRow = (session: NewSession): StudySession => ({
  ...stamps(),
  paused_at: null,
  paused_ms: 0,
  finished_at: null,
  completed: false,
  ...session,
})

/** As aulas vão como jsonb: o tipo gerado é o genérico do banco. */
const toRow = <T extends { lessons?: Course['lessons'] }>(row: T) =>
  row as Omit<T, 'lessons'> & { lessons?: NonNullable<Json> }

export const insertCourse = (course: NewCourse) => queueInsert('study_courses', toRow(course))
export const patchCourse = (id: string, patch: CoursePatch) => queueUpdate('study_courses', id, toRow(patch))
export const insertSession = (session: NewSession) => queueInsert('study_sessions', session)
export const patchSession = (id: string, patch: SessionPatch) => queueUpdate('study_sessions', id, patch)
