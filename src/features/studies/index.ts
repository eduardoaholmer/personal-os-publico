/** As telas vêm em arquivos à parte; aqui fica só o que é leve. */
export const loadStudiesPage = () => import('./components/StudiesPage')
export const loadStudySession = () => import('./components/StudyPage')
export { ARTS as courseArts } from './components/art'
export { lessonSteps } from './components/course-view'
export {
  type StudyOverview,
  useCourseOptions,
  useCourses,
  useStartStudy,
  useStudyDays,
  useStudyOverview,
} from './hooks'
export { blockDay, clockOf, hours, lessonsOf } from './labels'
export { doneCount, moduleAt, nextLesson, studiedMs } from './logic'
export { type Course } from './types'
