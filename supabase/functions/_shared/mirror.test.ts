// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { type Config } from './config.ts'
import { type GoogleClient, type GoogleEventBody, GoogleError, type RawGoogleEvent } from './google.ts'
import { googleEventId } from './mapping.ts'
import { createMirror } from './mirror.ts'
import { type FinishResult, type LinkRow, type PullTarget, type Store } from './store.ts'

const ID = '0b9c7f1e-2a4d-4c3b-9e8f-1a2b3c4d5e6f'
const EVENT_ID = googleEventId(ID)
const config = { appUrls: ['https://app.exemplo.test'] } as Config

/** Banco e Google de mentira, com estado: cada gravação muda o carimbo de quem gravou. */
function world() {
  let tick = 0
  const stamp = () => `2026-12-21T12:00:00.${String((tick += 1)).padStart(6, '0')}+00:00`
  const row: Record<string, unknown> = {
    id: ID,
    title: 'Reunião',
    all_day: false,
    starts_at: '2026-12-22T17:00:00+00:00',
    ends_at: '2026-12-22T18:00:00+00:00',
    starts_on: null,
    ends_on: null,
    location: '',
    notes: '',
    recurrence: 'FREQ=WEEKLY;BYDAY=TU',
    recurrence_until: null,
    recurrence_skip: [],
    updated_at: stamp(),
  }
  const link: LinkRow = {
    user_id: 'u1',
    source_type: 'event',
    source_id: ID,
    status: 'pending',
    google_calendar_id: null,
    google_event_id: null,
    attempts: 0,
    next_attempt_at: null,
    error: null,
    mirror: null,
    conflict: null,
    detached_days: [],
    updated_at: stamp(),
  }
  const events = new Map<string, RawGoogleEvent>()
  const log: string[] = []

  const store = {
    account: async () => ({ status: 'ok', refreshToken: 'r' }),
    dueLinks: async () => (link.status === 'pending' ? [{ ...link }] : []),
    syncContext: async () => ({
      link: structuredClone(link),
      source: structuredClone(row),
      wanted: true,
      time_zone: 'America/Sao_Paulo',
      target_calendar_id: 'fam',
    }),
    finishLink: vi.fn(async (read: LinkRow, result: FinishResult) => {
      if (read.updated_at !== link.updated_at) return false
      const { outcome, ...rest } = result
      Object.assign(link, rest, { updated_at: stamp() })
      if (outcome === 'synced' || outcome === 'gone') link.status = outcome
      return true
    }),
    applyRemote: vi.fn(
      async (read: LinkRow, at: string, patch: Record<string, unknown>, result: FinishResult) => {
        if (at !== row.updated_at || read.updated_at !== link.updated_at) return false
        Object.assign(row, patch, { updated_at: stamp() })
        return store.finishLink(read, result)
      },
    ),
    pullTargets: vi.fn(async (): Promise<PullTarget[]> => [
      { user_id: 'u1', pulled_at: '2026-12-21T11:00:00Z', calendars: ['fam'] },
    ]),
    markPulled: vi.fn(async () => {}),
    linksByEvent: vi.fn(async (_user: string, ids: string[]) =>
      ids.includes(link.google_event_id ?? '') ? [structuredClone(link)] : [],
    ),
  }

  /** Uma mudança feita por alguém no Google. */
  function edit(patch: Partial<RawGoogleEvent>, id = EVENT_ID) {
    events.set(id, { ...events.get(id), ...patch, id, updated: stamp() })
  }
  const google = {
    accessToken: async () => 'acesso',
    insertEvent: async (_t: string, _c: string, body: GoogleEventBody) => {
      log.push('criar')
      edit(body as Partial<RawGoogleEvent>, body.id)
      return structuredClone(events.get(EVENT_ID))
    },
    patchEvent: async (_t: string, _c: string, id: string, body: Partial<GoogleEventBody>) => {
      log.push(`gravar ${Object.keys(body).join(',')}`)
      edit(body as Partial<RawGoogleEvent>, id)
      return structuredClone(events.get(id))
    },
    getEvent: async (_t: string, _c: string, id: string) => structuredClone(events.get(id)),
    changes: vi.fn(async () => structuredClone([...events.values()])),
  }

  const mirror = createMirror({
    config,
    google: google as unknown as GoogleClient,
    store: store as unknown as Store,
    now: () => Date.parse('2026-12-21T12:00:00Z'),
  })
  /** Uma mudança feita no app: grava e entra na fila, como o gatilho do banco. */
  function change(patch: Record<string, unknown>) {
    Object.assign(row, patch, { updated_at: stamp() })
    Object.assign(link, { status: 'pending', updated_at: stamp() })
  }
  return { row, link, events, log, store, google, mirror, edit, change }
}

let w: ReturnType<typeof world>
beforeEach(async () => {
  w = world()
  await w.mirror.round()
  w.log.length = 0
  vi.clearAllMocks()
})

describe('app e Google em sincronia', () => {
  it('o próprio envio, listado de volta pelo Google, não gera trabalho', async () => {
    expect(await w.mirror.round()).toMatchObject({ synced: 0, pulled: 0 })
    expect(w.log).toEqual([])
    expect(w.store.markPulled).toHaveBeenCalledWith('u1', '2026-12-21T11:59:00.000Z')
  })

  it('mudança no Google chega ao app sem voltar para lá', async () => {
    w.edit({ summary: 'Reunião geral', location: 'Online' })
    expect(await w.mirror.round()).toMatchObject({ pulled: 1 })
    expect(w.row).toMatchObject({ title: 'Reunião geral', location: 'Online' })
    expect(w.log).toEqual([])
    expect(await w.mirror.round()).toMatchObject({ pulled: 0 })
  })

  it('cada lado mudou um campo antes de sincronizar: os dois ficam com tudo', async () => {
    w.edit({ location: 'Online' })
    w.change({ title: 'Do app' })
    await w.mirror.round()
    expect(w.row).toMatchObject({ title: 'Do app', location: 'Online' })
    expect(w.events.get(EVENT_ID)).toMatchObject({ summary: 'Do app', location: 'Online' })
    expect(w.log).toEqual(['gravar summary'])
  })

  it('o mesmo campo mudou nos dois: nada é sobrescrito e a escolha fica guardada', async () => {
    w.edit({ summary: 'Do Google' })
    w.change({ title: 'Do app' })
    await w.mirror.round()
    expect(w.row.title).toBe('Do app')
    expect(w.events.get(EVENT_ID)?.summary).toBe('Do Google')
    expect(w.link.conflict?.fields.title).toMatchObject({
      app: { title: 'Do app' },
      google: { title: 'Do Google' },
    })
  })

  it('o app mudou durante a busca: não grava por cima e tenta de novo depois', async () => {
    w.edit({ summary: 'Do Google' })
    const read = w.google.getEvent
    w.google.getEvent = async (...args) => {
      w.change({ location: 'Sala 3' })
      w.google.getEvent = read
      return read(...args)
    }
    await w.mirror.round()
    expect(w.row.title).toBe('Reunião')
    await w.mirror.round()
    expect(w.row).toMatchObject({ title: 'Do Google', location: 'Sala 3' })
    expect(w.events.get(EVENT_ID)?.location).toBe('Sala 3')
  })

  it('apagado no Google vira "gone"; restaurado lá, volta a acompanhar', async () => {
    w.edit({ status: 'cancelled' })
    await w.mirror.round()
    expect(w.link.status).toBe('gone')
    await w.mirror.round()
    expect(w.link.status).toBe('gone')
    w.edit({ status: 'confirmed', summary: 'De volta' })
    await w.mirror.round()
    expect([w.link.status, w.row.title]).toEqual(['synced', 'De volta'])
  })

  it('um dia da série mudado e outro apagado no Google', async () => {
    const day = (date: string, extra: Partial<RawGoogleEvent>) =>
      w.edit(
        { recurringEventId: EVENT_ID, originalStartTime: { dateTime: `${date}T14:00:00-03:00` }, ...extra },
        `${EVENT_ID}_${date}`,
      )
    day('2026-12-29', { status: 'cancelled' })
    day('2027-01-05', {
      summary: 'Reunião',
      start: { dateTime: '2027-01-05T16:00:00-03:00' },
      end: { dateTime: '2027-01-05T17:00:00-03:00' },
    })
    await w.mirror.round()
    expect(w.row.recurrence_skip).toEqual(['2026-12-29', '2027-01-05'])
    expect(w.link.detached_days).toEqual(['2027-01-05'])
    expect(w.log).toEqual([])
  })

  it('agenda que sumiu não impede as outras; outro erro mantém o ponto da busca', async () => {
    w.google.changes.mockRejectedValueOnce(new GoogleError(404, 'notFound', 'não há'))
    await w.mirror.round()
    expect(w.store.markPulled).toHaveBeenCalledTimes(1)

    w.edit({ summary: 'Do Google' })
    vi.spyOn(console, 'error').mockImplementationOnce(() => {})
    w.google.getEvent = async () => {
      throw new GoogleError(503, 'backendError', 'fora')
    }
    await w.mirror.round()
    expect(w.store.markPulled).toHaveBeenCalledTimes(1)
  })

  it('conta parada há muito tempo busca só até onde o Google responde', async () => {
    w.store.pullTargets.mockResolvedValueOnce([
      { user_id: 'u1', pulled_at: '2026-06-01T00:00:00Z', calendars: ['fam'] },
    ])
    await w.mirror.round()
    expect(w.google.changes).toHaveBeenCalledWith('acesso', 'fam', '2026-12-01T12:00:00.000Z')
  })
})
