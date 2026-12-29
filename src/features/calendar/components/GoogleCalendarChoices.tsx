import { Checkbox, ErrorState, Select, Skeleton, Switch } from '@/components/ui'
import { preferencesOf, useProfile, useUpdateProfile } from '@/features/profile'

import { GoogleReadError, useGoogleCalendars } from '../google'

/** Quais agendas aparecem no app e em qual o app cria eventos. */
export function GoogleCalendarChoices() {
  const calendars = useGoogleCalendars(true)
  const profile = useProfile()
  const update = useUpdateProfile()
  const prefs = preferencesOf(profile.data)
  const hidden = new Set(prefs.gcal_hidden_calendar_ids ?? [])

  if (calendars.isPending) return <Skeleton className="h-28 w-full max-w-md" />
  if (calendars.isError) {
    // Token recusado: a seção já mostra "O Google Agenda desconectou" quando o estado atualiza.
    if (calendars.error instanceof GoogleReadError && calendars.error.kind === 'reconnect') return null
    return (
      <ErrorState
        title="Não deu para ler suas agendas do Google"
        description="Confira a conexão e tente de novo."
        onRetry={() => void calendars.refetch()}
      />
    )
  }

  const list = calendars.data
  const target = prefs.gcal_target_calendar_id ?? list.find((c) => c.primary)?.id ?? ''

  function toggle(id: string, show: boolean) {
    const next = new Set(hidden)
    if (show) next.delete(id)
    else next.add(id)
    update.mutate({ preferences: { gcal_hidden_calendar_ids: [...next] } })
  }

  return (
    <>
      <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
        <legend className="mb-2 text-caption text-fg-2">Mostrar no Personal OS</legend>
        {list.map((c) => (
          <Checkbox
            key={c.id}
            label={c.name}
            checked={!hidden.has(c.id)}
            onChange={(e) => toggle(c.id, e.target.checked)}
          />
        ))}
      </fieldset>
      <Select
        label="Agenda onde o app cria eventos"
        hint="Tarefas e eventos que já estão lá mudam junto."
        value={target}
        onChange={(e) => update.mutate({ preferences: { gcal_target_calendar_id: e.target.value } })}
      >
        {list
          .filter((c) => c.writable)
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
      </Select>
      <Switch
        label="Pôr toda tarefa com horário na agenda"
        checked={prefs.gcal_tasks_default ?? false}
        onCheckedChange={(value) => update.mutate({ preferences: { gcal_tasks_default: value } })}
      />
      <p className="m-0 text-caption text-fg-3">
        Desligado, só vão as tarefas em que você tocar em “Pôr na agenda”. Cada tarefa pode ter a sua exceção.
      </p>
    </>
  )
}
