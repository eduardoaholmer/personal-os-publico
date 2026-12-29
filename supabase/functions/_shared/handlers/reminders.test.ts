// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { type DueReminder } from '../reminder-store.ts'
import { type Delivery, type Device, type VapidKeys } from '../webpush.ts'
import { createRemindersHandler, messageFor } from './reminders.ts'

const NOW = Date.parse('2026-12-22T12:00:00Z')
const APP = 'https://app.exemplo.test'
const device = (id: string): Device => ({
  id,
  endpoint: `https://fcm.googleapis.com/${id}`,
  p256dh: 'p',
  auth: 'a',
})
const due = (patch: Partial<DueReminder> = {}): DueReminder => ({
  source_type: 'task',
  source_id: 't1',
  slot: 1,
  title: 'Ligar para o banco',
  at: '2026-12-22T17:00:00Z',
  day: '2026-12-22',
  timed: true,
  time_zone: 'America/Sao_Paulo',
  devices: [device('d1'), device('d2')],
  ...patch,
})

function setup(reminders: DueReminder[] = [], results: Record<string, Delivery> = {}) {
  let saved: VapidKeys | null = null
  const store = {
    syncSecret: vi.fn(async () => 'segredo'),
    claim: vi.fn(async () => reminders),
    release: vi.fn(async () => {}),
    devices: vi.fn(async () => [device('d1')]),
    forget: vi.fn(async () => {}),
    keys: vi.fn(async (candidate?: VapidKeys) => (saved ??= candidate ?? null)),
  }
  const push = vi.fn(async (target: Device) => results[target.id] ?? ('sent' as Delivery))
  const handler = createRemindersHandler({
    config: { supabaseUrl: 'http://kong:8000', serviceKey: 'x', appUrls: [APP] },
    store,
    userFromJwt: async (jwt) => (jwt === 'jwt-bom' ? 'u1' : null),
    push,
    now: () => NOW,
  })
  const call = (body: unknown, headers: Record<string, string>) =>
    handler(
      new Request('http://kong:8000/functions/v1/reminders', {
        method: 'POST',
        headers: { origin: APP, ...headers },
        body: JSON.stringify(body),
      }),
    )
  return { store, push, call }
}
const tick = { 'x-sync-secret': 'segredo' }
const user = { authorization: 'Bearer jwt-bom' }

describe('texto do aviso', () => {
  it('diz o que é, quando é e aonde leva', () => {
    expect(messageFor(due(), NOW)).toEqual({
      title: 'Ligar para o banco',
      body: 'Tarefa · hoje às 14:00',
      url: '/tarefas?tarefa=t1',
      tag: 'task:t1',
    })
    expect(messageFor(due({ timed: false, day: '2026-12-23' }), NOW).body).toBe('Tarefa · prazo amanhã')
    expect(
      messageFor(
        due({ source_type: 'event', source_id: 'e1', at: null, timed: false, day: '2026-12-30' }),
        NOW,
      ),
    ).toMatchObject({ body: 'Evento · 30/12', url: '/agenda?dia=2026-12-30&evento=e1' })
  })

  it('hábito: abre a tela do dia, um aviso por dia', () => {
    const habit = due({ source_type: 'habit', source_id: 'h1', title: 'Ler', at: '2026-12-22T11:00:00Z' })
    expect(messageFor(habit, NOW)).toEqual({
      title: 'Ler',
      body: 'Hábito de hoje',
      url: '/habitos',
      tag: 'habit:h1:2026-12-22',
    })
  })

  it('conta e fatura: o nome e o dia, nunca o valor', () => {
    const bill = due({
      source_type: 'bill',
      source_id: 'b1',
      title: 'Internet',
      at: null,
      timed: false,
      day: '2026-12-23',
    })
    expect(messageFor(bill, NOW)).toEqual({
      title: 'Internet',
      body: 'Conta · vence amanhã',
      url: '/financas',
      tag: 'bill:b1:2026-12-23',
    })
    expect(messageFor({ ...bill, source_type: 'invoice', day: '2026-12-26' }, NOW).body).toBe(
      'Fatura · vence 26/12',
    )
  })

  it('congelador: o prato no título, a refeição e o dia dela no texto', () => {
    const thaw = due({
      source_type: 'thaw',
      source_id: 'p1',
      title: 'Lasanha',
      meal: 'Jantar',
      day: '2026-12-23',
    })
    expect(messageFor(thaw, NOW)).toEqual({
      title: 'Tire do congelador: Lasanha',
      body: 'Jantar de amanhã',
      url: '/alimentacao',
      tag: 'thaw:p1:2026-12-23',
    })
  })

  it('série: cada dia é um aviso; os dois lembretes do mesmo dia se trocam', () => {
    const event = { source_type: 'event', source_id: 'e1' } as const
    const tag = (patch: Partial<DueReminder>) => messageFor(due({ ...event, ...patch }), NOW).tag
    expect(tag({ day: '2026-12-22', slot: 1 })).toBe(tag({ day: '2026-12-22', slot: 2 }))
    expect(tag({ day: '2026-12-22' })).not.toBe(tag({ day: '2026-12-23' }))
  })

  it('o dia segue o fuso do perfil', () => {
    // 23h de São Paulo já é dia 23 em UTC.
    expect(messageFor(due({ at: '2026-12-23T02:00:00Z' }), NOW).body).toBe('Tarefa · hoje às 23:00')
  })
})

describe('função reminders', () => {
  it('rodada do banco: manda para todos os aparelhos', async () => {
    const t = setup([due()])
    expect(await (await t.call({ action: 'tick' }, tick)).json()).toEqual({ sent: 2, failed: 0 })
    expect(t.push).toHaveBeenCalledTimes(2)
    expect(t.store.release).not.toHaveBeenCalled()
  })

  it('esquece aparelho que desligou e não repete se chegou em outro', async () => {
    const t = setup([due()], { d1: 'gone', d2: 'sent' })
    await t.call({ action: 'tick' }, tick)
    expect(t.store.forget).toHaveBeenCalledWith(['d1'])
    expect(t.store.release).not.toHaveBeenCalled()
  })

  it('falhou em todos: devolve para tentar de novo', async () => {
    const t = setup([due()], { d1: 'failed', d2: 'gone' })
    expect(await (await t.call({ action: 'tick' }, tick)).json()).toEqual({ sent: 0, failed: 1 })
    expect(t.store.release).toHaveBeenCalledWith(expect.objectContaining({ source_id: 't1' }))
  })

  it('sem segredo ou sem sessão, 401', async () => {
    const t = setup([due()])
    expect((await t.call({ action: 'tick' }, { 'x-sync-secret': 'errado' })).status).toBe(401)
    expect((await t.call({ action: 'tick' }, { 'x-sync-secret': '' })).status).toBe(401)
    expect((await t.call({ action: 'key' }, {})).status).toBe(401)
    expect((await t.call({ action: 'tick' }, user)).status).toBe(400)
    expect(t.store.claim).not.toHaveBeenCalled()
  })

  it('cria o par de chaves uma vez e só mostra a pública', async () => {
    const t = setup()
    const first = (await (await t.call({ action: 'key' }, user)).json()) as { publicKey: string }
    const second = (await (await t.call({ action: 'key' }, user)).json()) as { publicKey: string }
    expect(first).toEqual({ publicKey: expect.stringMatching(/^[\w-]{87}$/) })
    expect(second).toEqual(first)
  })

  it('aviso de teste vai para os aparelhos da conta', async () => {
    const t = setup()
    expect(await (await t.call({ action: 'test' }, user)).json()).toEqual({ sent: 1 })
    expect(t.store.devices).toHaveBeenCalledWith('u1')
  })
})
