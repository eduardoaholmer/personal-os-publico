import { useOpenItem, useTodayAgenda, type TimedItem } from '@/features/calendar'
import { isOut, type MealOverview, type Slot } from '@/features/food'
import { type Course, nextLesson, type StudyOverview } from '@/features/studies'
import { useWorkspaceFilter } from '@/features/workspaces'
import { localParts, zonedToUtc } from '@/lib/dates'

import { type Focus, focusOf, POINT_MINUTES, type Timing } from './day'
import { type DashboardData } from './useDashboardData'

/** Uma coisa com hora hoje, venha do calendário, das tarefas, do Google ou da alimentação. */
export type DayItem = Timing & {
  /** Onde é ou de que faz parte: "Sala 2", "Site novo", "Jantar, 287 kcal". */
  place: string
  /** A cor do espaço. O Google e as refeições não têm espaço. */
  dot?: string
  source: { from: 'calendar'; item: TimedItem } | { from: 'food'; slot: Slot }
  /** O curso de um bloco de estudo. */
  course?: Course
}
export type DayFocus = Focus<DayItem>

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

function calendarItem(
  item: TimedItem,
  dayStart: number,
  { wsById, projectNames }: DashboardData,
  { courses }: StudyOverview,
): DayItem {
  const ws = wsById.get(item.workspaceId ?? '')
  const start = Math.max(0, Math.round((item.startsAt - dayStart) / 60_000))
  const base = {
    key: item.key,
    title: item.title,
    kind: item.kind,
    start,
    end: Math.round((item.endsAt - dayStart) / 60_000),
    done: item.done,
    dot: ws?.dotClass,
    source: { from: 'calendar' as const, item },
  }
  if (item.kind === 'google') return { ...base, place: item.google.location || 'Google Agenda' }
  if (item.kind === 'task')
    return {
      ...base,
      end: start + POINT_MINUTES,
      place: projectNames.get(item.task.project_id ?? '') ?? ws?.name ?? '',
    }
  const course = courses.find((c) => c.id === item.event.course_id)
  if (!course) return { ...base, place: item.event.location || (ws?.name ?? '') }
  // O bloco com o nome automático diz qual é a aula; o que a pessoa escreveu fica como está.
  const lesson = nextLesson(course)
  const named = item.title !== `Estudar ${course.name}`
  return { ...base, title: named || !lesson ? item.title : lesson.title, place: course.name, course }
}

function mealItem(slot: Slot, kcal: string): DayItem {
  const start = minutesOf(slot.meal.at_time)
  return {
    key: `meal:${slot.meal.id}`,
    title: slot.name,
    kind: 'meal',
    start,
    end: start + POINT_MINUTES,
    done: slot.status === 'done',
    place: [slot.meal.name, isOut(slot) ? 'fora de casa' : kcal].filter(Boolean).join(', '),
    source: { from: 'food', slot },
  }
}

/** O dia inteiro numa linha só, com o que é agora e como abrir cada coisa. */
export function useDay({
  data,
  meals,
  studies,
}: {
  data: DashboardData
  meals: MealOverview
  studies: StudyOverview
}) {
  const agenda = useTodayAgenda()
  const { filter } = useWorkspaceFilter()
  const { day, tomorrow, today, timeZone, google } = agenda
  const { open, details } = useOpenItem({ today, timeZone, googleEnabled: google.enabled })
  const { hour, minute } = localParts(agenda.now, timeZone)
  const now = hour * 60 + minute
  const dayStart = zonedToUtc(today, '00:00', timeZone).getTime()

  // Como o Google, a alimentação não tem espaço: só entra em "Todos os espaços".
  const slots = filter === 'all' ? meals.today : []
  const items = [
    ...day.timed.map((item) => calendarItem(item, dayStart, data, studies)),
    ...slots
      .filter((slot) => slot.entry && slot.entry.place !== 'skipped')
      .map((slot) => mealItem(slot, meals.kcalOf(slot))),
  ].sort((a, b) => a.start - b.start || a.end - b.end)

  return {
    items,
    now,
    today,
    timeZone,
    focus: focusOf(items, now),
    allDay: day.chips
      .filter((chip) => chip.kind === 'event' || chip.kind === 'google')
      .map((chip) => chip.title),
    /** O primeiro compromisso de amanhã, sem o que só atravessou a meia-noite. */
    tomorrow: tomorrow.timed.find((item) => !item.done && item.start > 0),
    tomorrowDay: tomorrow.day,
    google,
    openCalendar: open,
    details,
    isPending: agenda.isPending,
    isError: agenda.isError,
    refetch: agenda.refetch,
  }
}
export type Day = ReturnType<typeof useDay>
