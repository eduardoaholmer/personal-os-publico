import { type ServerConfig } from '../config.ts'
import { bearer, corsHeaders, json } from '../http.ts'
import { type DueReminder, type ReminderStore } from '../reminder-store.ts'
import { timingSafeEqual } from '../state.ts'
import { createVapidKeys, type Device, type Delivery, type Pusher, type VapidKeys } from '../webpush.ts'

export type ReminderDeps = {
  config: ServerConfig
  store: ReminderStore
  userFromJwt: (jwt: string) => Promise<string | null>
  push: Pusher
  now: () => number
}

/** O que o service worker recebe (public/push-sw.js). */
export type PushMessage = { title: string; body: string; url: string; tag: string }

function dayKey(at: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(at)
}

/** "hoje", "amanhã" ou "24/12". */
function dayLabel(day: string, now: number, timeZone: string): string {
  if (day === dayKey(now, timeZone)) return 'hoje'
  if (day === dayKey(now + 86_400_000, timeZone)) return 'amanhã'
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`
}

export function messageFor(reminder: DueReminder, now: number): PushMessage {
  const { source_type: type, source_id: id, time_zone: timeZone, at, day } = reminder
  // A hora do hábito é a do próprio aviso: repetir não ajuda. O toque abre o dia para marcar.
  if (type === 'habit')
    return { title: reminder.title, body: 'Hábito de hoje', url: '/habitos', tag: `habit:${id}:${day}` }
  // Conta e fatura: o nome e o dia, nunca o valor. O aviso aparece com a tela bloqueada.
  if (type === 'bill' || type === 'invoice')
    return {
      title: reminder.title,
      body: `${type === 'bill' ? 'Conta' : 'Fatura'} · vence ${day ? dayLabel(day, now, timeZone) : 'em breve'}`,
      url: '/financas',
      tag: `${type}:${id}:${day}`,
    }
  if (type === 'thaw')
    return {
      title: `Tire do congelador: ${reminder.title}`,
      body: [reminder.meal ?? 'Refeição', day ? `de ${dayLabel(day, now, timeZone)}` : ''].join(' ').trim(),
      url: '/alimentacao',
      tag: `thaw:${id}:${day}`,
    }
  const task = type === 'task'
  let when = ''
  if (reminder.timed && at) {
    const instant = Date.parse(at)
    const time = new Intl.DateTimeFormat('pt-BR', { timeZone, hour: '2-digit', minute: '2-digit' }).format(
      instant,
    )
    when = `${dayLabel(dayKey(instant, timeZone), now, timeZone)} às ${time}`
  } else if (day) {
    when = `${task ? 'prazo ' : ''}${dayLabel(day, now, timeZone)}`
  }
  return {
    title: reminder.title,
    body: `${task ? 'Tarefa' : 'Evento'} · ${when}`,
    url: task ? `/tarefas?tarefa=${id}` : `/agenda?${day ? `dia=${day}&` : ''}evento=${id}`,
    // O segundo aviso do mesmo item troca o primeiro. Numa série, cada dia é um aviso.
    tag: task || !day ? `${type}:${id}` : `${type}:${id}:${day}`,
  }
}

export function createRemindersHandler({ config, store, userFromJwt, push, now }: ReminderDeps) {
  const encoder = new TextEncoder()

  async function serverKeys(): Promise<VapidKeys> {
    const keys = (await store.keys()) ?? (await store.keys(await createVapidKeys()))
    if (!keys) throw new Error('sem par de chaves')
    return keys
  }

  async function sendAll(devices: Device[], message: PushMessage, keys: VapidKeys): Promise<Delivery[]> {
    const text = JSON.stringify(message)
    const results = await Promise.all(devices.map((device) => push(device, text, keys)))
    await store.forget(devices.filter((_, i) => results[i] === 'gone').map((device) => device.id))
    return results
  }

  async function tick(): Promise<Response> {
    const due = await store.claim(100)
    const counts = { sent: 0, failed: 0 }
    if (due.length === 0) return json(counts)
    const keys = await serverKeys()
    for (const reminder of due) {
      const results = await sendAll(reminder.devices, messageFor(reminder, now()), keys)
      const sent = results.filter((r) => r === 'sent').length
      counts.sent += sent
      // Chegou em algum aparelho: não repete. Falhou em todos: tenta no próximo minuto.
      if (sent === 0 && results.includes('failed')) {
        counts.failed += 1
        await store.release(reminder)
      }
    }
    return json(counts)
  }

  return async function handle(req: Request): Promise<Response> {
    const cors = corsHeaders(req.headers.get('origin'), config.appUrls)
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (req.method !== 'POST') return json({ error: 'rota' }, 404, cors)

    const given = req.headers.get('x-sync-secret')
    if (given !== null) {
      const secret = await store.syncSecret()
      if (!secret || !timingSafeEqual(encoder.encode(given), encoder.encode(secret)))
        return json({ error: 'segredo' }, 401)
      return tick()
    }

    const jwt = bearer(req)
    const userId = jwt ? await userFromJwt(jwt) : null
    if (!userId) return json({ error: 'sem-sessao' }, 401, cors)
    const body = (await req.json().catch(() => ({}))) as { action?: unknown }

    if (body.action === 'key') return json({ publicKey: (await serverKeys()).publicKey }, 200, cors)
    if (body.action === 'test') {
      const results = await sendAll(
        await store.devices(userId),
        { title: 'Avisos ligados', body: 'Seus lembretes chegam assim.', url: '/preferencias', tag: 'teste' },
        await serverKeys(),
      )
      return json({ sent: results.filter((r) => r === 'sent').length }, 200, cors)
    }
    return json({ error: 'acao' }, 400, cors)
  }
}
