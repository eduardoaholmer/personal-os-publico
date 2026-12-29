import {
  conflictFieldLabel,
  conflictValue,
  useCalendarConflicts,
  useResolveCalendarConflict,
} from '@/features/calendar'
import { useTimeZone } from '@/features/profile'
import { useProjects } from '@/features/projects'
import { useWorkspaces } from '@/features/workspaces'
import { resolveConflict } from '@/lib/sync/outbox'
import { useOutbox } from '@/lib/sync/useSyncStatus'

import { conflictTitle, fieldLabel, formatValue, timeOf } from './labels'

type Side = { heading: string; action: string; disabled?: boolean; choose: () => Promise<unknown> }

/** Uma escolha pronta para a tela, venha da fila do aparelho ou do Google Agenda. */
export type Choice = {
  id: string
  title: string
  item: string
  fields: Array<{ label: string; mine: string; theirs: string }>
  mine: Side
  theirs: Side
}

/** Tudo o que espera uma escolha: outro aparelho e Google Agenda, na mesma fila. */
export function useConflictChoices(): Choice[] {
  const timeZone = useTimeZone()
  const workspaces = useWorkspaces()
  const projects = useProjects()
  const { conflicts } = useOutbox()
  const google = useCalendarConflicts()
  const resolveGoogle = useResolveCalendarConflict()
  const names = Object.fromEntries([
    ...(workspaces.data ?? []).map((w) => [w.id, w.name]),
    ...(projects.data ?? []).map((p) => [p.id, p.name]),
  ])
  const at = (iso: string) => {
    const time = timeOf(iso, timeZone)
    return time ? ` · ${time}` : ''
  }

  return [
    ...conflicts.map((conflict): Choice => {
      const show = (field: string, value: unknown) => formatValue(field, value, { timeZone, names })
      return {
        id: conflict.id,
        title: conflictTitle(conflict.table),
        item: conflict.label,
        fields: conflict.fields.map((f) => ({
          label: fieldLabel(f.field),
          mine: show(f.field, f.mine),
          theirs: show(f.field, f.theirs),
        })),
        mine: {
          heading: `Neste aparelho${at(conflict.editedAt)}`,
          action: 'Manter deste aparelho',
          choose: () => resolveConflict(conflict.id, 'mine'),
        },
        theirs: {
          heading: `Em outro aparelho${at(conflict.serverAt)}`,
          action: 'Usar a do outro aparelho',
          choose: () => resolveConflict(conflict.id, 'theirs'),
        },
      }
    }),
    ...google.map((conflict): Choice => {
      const { type, id } = conflict
      const choose = (choice: 'app' | 'google') => () => resolveGoogle.mutateAsync({ type, id, choice })
      return {
        id: `google:${type}:${id}`,
        title: `${type === 'task' ? 'Esta tarefa' : 'Este evento'} mudou aqui e no Google Agenda`,
        item: conflict.title,
        fields: conflict.fields.map((f) => ({
          label: conflictFieldLabel(f.name),
          mine: conflictValue(f.name, f.app, timeZone),
          theirs: conflictValue(f.name, f.google, timeZone),
        })),
        mine: { heading: 'No app', action: 'Manter a do app', choose: choose('app') },
        theirs: {
          heading: 'No Google Agenda',
          action: 'Usar a do Google',
          disabled: conflict.fields.some((f) => !f.google),
          choose: choose('google'),
        },
      }
    }),
  ]
}
