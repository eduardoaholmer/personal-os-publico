import { useMemo } from 'react'

import { busyMinutes, itemsForDay, useCalendarSources } from '@/features/calendar'
import { useCaptureTask } from '@/features/capture'
import { useTimeZone } from '@/features/profile'
import { useProjectOptions } from '@/features/projects'
import { TasksPage } from '@/features/tasks'
import { addDays, localDateKey, zonedToUtc } from '@/lib/dates'

/** Tarefas com o que vem de outros módulos: captura, projetos e agenda (as features não se importam). */
export function TasksRoute() {
  const projects = useProjectOptions()
  const capture = useCaptureTask()
  return <TasksPage capture={capture} projects={projects} agenda={renderBusy} />
}

const renderBusy = (day: string) => <Busy day={day} />

/** "· 2h de agenda" num dia do menu "Quando?". Só pede os eventos quando o menu abre. */
function Busy({ day }: { day: string }) {
  const timeZone = useTimeZone()
  const today = localDateKey(new Date(), timeZone)
  // A mesma semana para todas as opções: um pedido só ao Google.
  const range = useMemo(
    () => ({
      from: zonedToUtc(today, '00:00', timeZone).toISOString(),
      to: zonedToUtc(addDays(today, 8), '00:00', timeZone).toISOString(),
    }),
    [today, timeZone],
  )
  const { sources } = useCalendarSources(range)
  const minutes = Math.round(busyMinutes(itemsForDay(day, sources)))
  if (!minutes) return null
  const [h, m] = [Math.floor(minutes / 60), minutes % 60]
  return <> · {h ? `${h}h${m ? String(m).padStart(2, '0') : ''}` : `${m}min`} de agenda</>
}
