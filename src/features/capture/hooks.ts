import { useNavigate } from 'react-router'

import { toast } from '@/components/ui'
import { useEventMutations } from '@/features/calendar'
import { useIdeaMutations } from '@/features/ideas'
import { type ReadLink, titleFromUrl, useLibraryActions } from '@/features/library'
import { useNoteMutations } from '@/features/notes'
import { useTimeZone } from '@/features/profile'
import { useTaskMutations } from '@/features/tasks'
import { useActiveWorkspaces, useWorkspaceFilter } from '@/features/workspaces'
import { addDays, localDateKey, relativeDayLong, zonedToUtc } from '@/lib/dates'
import { type ParsedCapture, parseCapture } from '@/lib/parse-capture'

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

/**
 * Cria a partir do texto livre e mostra o aviso com Desfazer e Abrir. A tarefa também sai daqui
 * no "Criar tarefa" do ⌘K, no campo do dashboard e na lista de Tarefas.
 */
export function useCaptureTask() {
  const timeZone = useTimeZone()
  const { active } = useActiveWorkspaces()
  const { workspace: filtered } = useWorkspaceFilter()
  const { create, update } = useTaskMutations()
  const navigate = useNavigate()
  const notes = useNoteMutations()
  const events = useEventMutations()
  const ideas = useIdeaMutations()
  const library = useLibraryActions()
  const today = localDateKey(new Date(), timeZone)
  // Sem #espaço, vai para o espaço filtrado ou para o primeiro da lista.
  const defaultWorkspace = filtered ?? active[0]
  const workspaces = active.map((w) => ({ id: w.id, name: w.name, color: w.color }))

  function parse(text: string, ignore: string[] = [], event = false) {
    return parseCapture(text, { today, workspaces, ignore, event })
  }

  function whenLabel(parsed: ParsedCapture) {
    if (!parsed.day) return null
    const day = relativeDayLong(parsed.day.value, today)
    if (!parsed.time) return day
    return `${day} · ${parsed.time.value}${parsed.until ? ` às ${parsed.until.value}` : ''}`
  }

  /** `day` é o dia de quem não escreveu nenhum: o campo "para hoje" do dashboard usa. */
  function save(read: ParsedCapture, day?: string): string | undefined {
    const parsed = read.day || !day ? read : { ...read, day: { value: day, token: '', key: 'day' } }
    const workspace = parsed.workspace ? active.find((w) => w.id === parsed.workspace?.id) : defaultWorkspace
    if (!workspace || !parsed.title) return undefined
    const id = crypto.randomUUID()
    const due = parsed.day?.value
    create.mutate({
      id,
      workspace_id: workspace.id,
      title: parsed.title,
      priority: parsed.priority?.value ?? 'medium',
      due_at: due
        ? parsed.time
          ? zonedToUtc(due, parsed.time.value, timeZone).toISOString()
          : `${due}T00:00:00.000Z`
        : null,
      has_time: Boolean(due && parsed.time),
      position: Date.now(),
    })
    const when = whenLabel(parsed)
    toast({
      tone: 'success',
      ...(isOffline()
        ? { message: 'Salvo no aparelho.', detail: 'Sincroniza quando a internet voltar.' }
        : {
            message: 'Tarefa criada',
            detail: [workspace.name, when?.toLocaleLowerCase('pt-BR')].filter(Boolean).join(' · '),
          }),
      actions: [
        {
          label: 'Desfazer',
          onClick: () => update.mutate({ id, patch: { deleted_at: new Date().toISOString() } }),
        },
        { label: 'Abrir', onClick: () => void navigate(`/tarefas?tarefa=${id}`) },
      ],
    })
    return id
  }

  /** O aviso de quando algo foi criado, com "Desfazer" e "Abrir". */
  function created(message: string, detail: string, undo: () => void, path: string) {
    toast({
      tone: 'success',
      ...(isOffline()
        ? { message: 'Salvo no aparelho.', detail: 'Sincroniza quando a internet voltar.' }
        : { message, detail }),
      actions: [
        { label: 'Desfazer', onClick: undo },
        { label: 'Abrir', onClick: () => void navigate(path) },
      ],
    })
  }
  const target = (parsed: ParsedCapture) =>
    parsed.workspace ? active.find((w) => w.id === parsed.workspace?.id) : defaultWorkspace
  const trashed = () => ({ deleted_at: new Date().toISOString() })

  /** Nota rápida: o texto vira o título; só o # do espaço é lido. */
  function saveNote(parsed: ParsedCapture): string | undefined {
    const workspace = target(parsed)
    if (!workspace || !parsed.title) return undefined
    const id = crypto.randomUUID()
    notes.create.mutate({ id, workspace_id: workspace.id, title: parsed.title })
    created(
      'Nota criada',
      workspace.name,
      () => notes.update.mutate({ id, patch: trashed() }),
      `/anotacoes/${id}`,
    )
    return id
  }

  /** Ideia: uma linha, na etapa Capturada. */
  function saveIdea(parsed: ParsedCapture): string | undefined {
    const workspace = target(parsed)
    if (!workspace || !parsed.title) return undefined
    const id = crypto.randomUUID()
    ideas.create.mutate({ id, workspace_id: workspace.id, title: parsed.title })
    created(
      'Ideia guardada',
      workspace.name,
      () => ideas.update.mutate({ id, patch: trashed() }),
      `/ideias?ideia=${id}`,
    )
    return id
  }

  /** Link: precisa do endereço; o nome é o que veio junto dele ou o que o endereço diz. */
  function saveLink(parsed: ParsedCapture, link: ReadLink | null): string | undefined {
    const workspace = target(parsed)
    if (!workspace || !link) return undefined
    const { url } = link
    const title = parsed.title || titleFromUrl(url)
    const { id, undo } = library.add({ url, title, kind: 'read', workspace_id: workspace.id })
    if (undo) created('Link salvo', workspace.name, undo, `/biblioteca?livro=${id}`)
    return id
  }

  /** Evento: precisa de um dia. Sem hora vale o dia inteiro; sem hora de fim, dura uma hora. */
  function saveEvent(parsed: ParsedCapture): string | undefined {
    const workspace = target(parsed)
    const day = parsed.day?.value
    if (!workspace || !parsed.title || !day) return undefined
    const id = crypto.randomUUID()
    const from = parsed.time?.value
    const until = parsed.until?.value
    const at = (key: string, time: string) => zonedToUtc(key, time, timeZone)
    const start = from ? at(day, from) : null
    // "das 22h às 2h" termina no dia seguinte.
    const end = until ? at(until > (from ?? '') ? day : addDays(day, 1), until) : null
    events.create.mutate({
      id,
      workspace_id: workspace.id,
      title: parsed.title,
      ...(start
        ? {
            all_day: false,
            starts_at: start.toISOString(),
            ends_at: (end ?? new Date(start.getTime() + 3_600_000)).toISOString(),
          }
        : { all_day: true, starts_on: day, ends_on: day }),
    })
    created(
      'Evento criado',
      [workspace.name, whenLabel(parsed)?.toLocaleLowerCase('pt-BR')].filter(Boolean).join(' · '),
      () => events.update.mutate({ id, patch: trashed() }),
      `/agenda?dia=${day}&evento=${id}`,
    )
    return id
  }

  return {
    parse,
    save,
    whenLabel,
    defaultWorkspace,
    workspaces,
    /** Guarda no tipo escolhido na captura rápida. */
    saveAs: {
      task: (parsed: ParsedCapture) => save(parsed),
      note: saveNote,
      idea: saveIdea,
      event: saveEvent,
      link: saveLink,
    },
  }
}
