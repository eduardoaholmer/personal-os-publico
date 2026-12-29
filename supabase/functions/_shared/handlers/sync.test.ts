// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { type Config } from '../config.ts'
import { type GoogleClient, GoogleError } from '../google.ts'
import { type FinishResult, type LinkRow, type Store, type SyncContext } from '../store.ts'
import { createSyncHandler } from './sync.ts'

const NOW = Date.parse('2026-12-21T12:00:00.000Z')
const TASK_ID = '0b9c7f1e-2a4d-4c3b-9e8f-1a2b3c4d5e6f'
const EVENT_ID = 'pos0b9c7f1e2a4d4c3b9e8f1a2b3c4d5e6f'
const config: Config = {
  supabaseUrl: 'http://kong:8000',
  serviceKey: 'sb_secret_x',
  googleClientId: 'id',
  googleClientSecret: 'segredo',
  appUrls: ['http://localhost:5190', 'https://app.exemplo.test'],
  functionsUrl: 'http://127.0.0.1:54421/functions/v1',
}

const task = {
  id: TASK_ID,
  title: 'Ligar',
  due_at: '2026-12-21T15:00:00+00:00',
  has_time: true,
  completed_at: null,
}

function context(link: Partial<LinkRow> = {}, extra: Partial<SyncContext> = {}): SyncContext {
  return {
    link: {
      user_id: 'u1',
      source_type: 'task',
      source_id: TASK_ID,
      status: 'pending',
      google_calendar_id: null,
      google_event_id: null,
      attempts: 0,
      next_attempt_at: null,
      error: null,
      mirror: null,
      conflict: null,
      detached_days: [],
      updated_at: '2026-12-21T11:59:00.000001+00:00',
      ...link,
    },
    source: task,
    wanted: true,
    time_zone: 'America/Sao_Paulo',
    target_calendar_id: 'fam',
    ...extra,
  }
}

function setup(ctx: SyncContext | null = context()) {
  const finished: Array<{ link: LinkRow; result: FinishResult }> = []
  const store = {
    secrets: vi.fn(async () => ({ stateSecret: 's', syncSecret: 'segredo-sync' })),
    account: vi.fn(async () => ({
      email: 'ana@gmail.test',
      status: 'ok' as 'ok' | 'revoked',
      refreshToken: 'renova',
      timeZone: 'America/Sao_Paulo',
      preferences: {},
    })),
    markRevoked: vi.fn(async () => {}),
    dueLinks: vi.fn(async () => [] as LinkRow[]),
    pullTargets: vi.fn(async () => []),
    syncContext: vi.fn(async () => ctx),
    finishLink: vi.fn(async (link: LinkRow, result: FinishResult) => {
      finished.push({ link, result })
      return true
    }),
  }
  const google = {
    accessToken: vi.fn(async () => 'acesso'),
    insertEvent: vi.fn(async () => ({ id: EVENT_ID, status: 'confirmed' as const })),
    patchEvent: vi.fn(async () => ({ id: EVENT_ID, status: 'confirmed' as const })),
    getEvent: vi.fn(async () => ({ id: EVENT_ID, status: 'confirmed' as const })),
    moveEvent: vi.fn(async () => ({ id: EVENT_ID, status: 'confirmed' as const })),
    deleteEvent: vi.fn(async () => {}),
  }
  const handler = createSyncHandler({
    config,
    google: google as unknown as GoogleClient,
    store: store as unknown as Store,
    now: () => NOW,
  })
  return { store, google, handler, finished }
}

const send = (handler: (req: Request) => Promise<Response>, body: unknown, secret = 'segredo-sync') =>
  handler(
    new Request('http://kong:8000/functions/v1/calendar-sync', {
      method: 'POST',
      headers: { 'x-sync-secret': secret, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
const one = { user_id: 'u1', source_type: 'task', source_id: TASK_ID }

describe('calendar-sync', () => {
  it('sem o segredo certo, 401', async () => {
    const t = setup()
    expect((await send(t.handler, one, 'errado')).status).toBe(401)
    expect((await send(t.handler, one, '')).status).toBe(401)
  })

  it('primeira vez: cria na agenda de destino com o id fixo', async () => {
    const t = setup()
    const res = await send(t.handler, one)
    expect(await res.json()).toMatchObject({ synced: 1 })
    expect(t.google.insertEvent).toHaveBeenCalledWith(
      'acesso',
      'fam',
      expect.objectContaining({
        id: EVENT_ID,
        summary: 'Ligar',
        description: expect.stringContaining('https://app.exemplo.test/tarefas?tarefa='),
      }),
    )
    expect(t.finished[0]?.result).toMatchObject({
      outcome: 'synced',
      google_calendar_id: 'fam',
      google_event_id: EVENT_ID,
    })
  })

  it('id já existe no Google (409): atualiza e desfaz o apagado', async () => {
    const t = setup()
    t.google.insertEvent.mockRejectedValueOnce(new GoogleError(409, 'duplicate', 'existe'))
    await send(t.handler, one)
    expect(t.google.patchEvent).toHaveBeenCalledWith(
      'acesso',
      'fam',
      EVENT_ID,
      expect.objectContaining({ status: 'confirmed' }),
    )
    expect(t.finished[0]?.result).toMatchObject({ outcome: 'synced' })
  })

  it('agenda de destino mudou: move e atualiza', async () => {
    const t = setup(context({ status: 'pending', google_calendar_id: 'primary', google_event_id: EVENT_ID }))
    await send(t.handler, one)
    expect(t.google.moveEvent).toHaveBeenCalledWith('acesso', 'primary', EVENT_ID, 'fam')
    expect(t.google.patchEvent).toHaveBeenCalledWith(
      'acesso',
      'fam',
      EVENT_ID,
      expect.not.objectContaining({ id: expect.anything() }),
    )
    expect(t.finished[0]?.result).toMatchObject({
      outcome: 'synced',
      google_calendar_id: 'fam',
      google_event_id: EVENT_ID,
    })
  })

  it('já movido numa tentativa anterior: segue e atualiza na agenda nova', async () => {
    const t = setup(context({ google_calendar_id: 'primary', google_event_id: EVENT_ID, attempts: 1 }))
    t.google.moveEvent.mockRejectedValueOnce(new GoogleError(404, 'notFound', 'não há'))
    await send(t.handler, one)
    expect(t.finished[0]?.result).toMatchObject({
      outcome: 'synced',
      google_calendar_id: 'fam',
      google_event_id: EVENT_ID,
    })
  })

  it('atualizar não manda status, para não desfazer o que foi apagado no Google', async () => {
    const t = setup(context({ google_calendar_id: 'fam', google_event_id: EVENT_ID }))
    await send(t.handler, one)
    expect(t.google.moveEvent).not.toHaveBeenCalled()
    expect(t.google.patchEvent).toHaveBeenCalledWith(
      'acesso',
      'fam',
      EVENT_ID,
      expect.not.objectContaining({ status: expect.anything() }),
    )
  })

  it('apagado no Google (cancelado ou 410): "gone"', async () => {
    const t = setup(context({ google_calendar_id: 'fam', google_event_id: EVENT_ID }))
    t.google.patchEvent.mockResolvedValueOnce({ id: EVENT_ID, status: 'cancelled' as never })
    await send(t.handler, one)
    expect(t.finished[0]?.result).toEqual({ outcome: 'gone' })

    const u = setup(context({ google_calendar_id: 'fam', google_event_id: EVENT_ID }))
    u.google.patchEvent.mockRejectedValueOnce(new GoogleError(410, 'deleted', 'apagado'))
    await send(u.handler, one)
    expect(u.finished[0]?.result).toEqual({ outcome: 'gone' })
  })

  it('tirar da agenda: apaga no Google; 404 também conta como feito', async () => {
    const t = setup(
      context(
        { status: 'removing', google_calendar_id: 'fam', google_event_id: EVENT_ID },
        { wanted: false },
      ),
    )
    await send(t.handler, one)
    expect(t.google.deleteEvent).toHaveBeenCalledWith('acesso', 'fam', EVENT_ID)
    expect(t.finished[0]?.result).toEqual({ outcome: 'removed' })

    const u = setup(context({ status: 'removing' }, { wanted: false, source: null }))
    u.google.deleteEvent.mockRejectedValueOnce(new GoogleError(404, 'notFound', 'não há'))
    await send(u.handler, one)
    expect(u.google.deleteEvent).toHaveBeenCalledWith('acesso', 'fam', EVENT_ID)
    expect(u.finished[0]?.result).toEqual({ outcome: 'removed' })
  })

  it('erro do Google agenda nova tentativa', async () => {
    const t = setup()
    t.google.insertEvent.mockRejectedValueOnce(new GoogleError(503, 'backendError', 'fora'))
    await send(t.handler, one)
    expect(t.finished[0]?.result).toEqual({
      outcome: 'failed',
      status: 'pending',
      error: 'O Google Agenda não respondeu',
      attempts: 1,
      next_attempt_at: '2026-12-21T12:01:00.000Z',
    })
  })

  it('token recusado marca a conta e não grava o vínculo', async () => {
    const t = setup()
    t.google.accessToken.mockRejectedValueOnce(new GoogleError(400, 'invalid_grant', 'revogado'))
    await send(t.handler, one)
    expect(t.store.markRevoked).toHaveBeenCalledWith('u1')
    expect(t.store.finishLink).not.toHaveBeenCalled()
  })

  it('pula vínculo já sincronizado, com espera no futuro ou de conta revogada', async () => {
    const synced = setup(context({ status: 'synced' }))
    expect(await (await send(synced.handler, one)).json()).toMatchObject({ skipped: 1 })
    const later = setup(context({ next_attempt_at: '2026-12-21T12:30:00Z' }))
    expect(await (await send(later.handler, one)).json()).toMatchObject({ skipped: 1 })
    const revoked = setup()
    revoked.store.account.mockResolvedValueOnce({ ...(await revoked.store.account()), status: 'revoked' })
    expect(await (await send(revoked.handler, one)).json()).toMatchObject({ skipped: 1 })
    expect(revoked.google.accessToken).not.toHaveBeenCalled()
  })

  it('rodada do pg_cron: processa os vencidos e pega o token uma vez por usuário', async () => {
    const t = setup()
    const base = context().link
    t.store.dueLinks.mockResolvedValueOnce([base, { ...base, source_id: 'outro' }])
    const res = await send(t.handler, { action: 'retry' })
    expect(await res.json()).toMatchObject({ synced: 2 })
    expect(t.store.dueLinks).toHaveBeenCalledWith(100)
    expect(t.store.syncContext).toHaveBeenCalledTimes(2)
    expect(t.google.accessToken).toHaveBeenCalledTimes(1)
  })
})
