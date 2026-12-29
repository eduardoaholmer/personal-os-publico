import { type Session } from '@supabase/supabase-js'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { signOut } from '@/features/auth'
import { useWorkspaceFilterStore } from '@/features/workspaces'
import { addEvent, addTask, CAL_NOW, seedCalendar } from '@/test/calendar-fixtures'
import { createFakeDb, type FakeDb, fakeClient } from '@/test/fake-supabase'
import { renderApp } from '@/test/render-app'

const h = vi.hoisted(() => ({
  db: undefined as unknown as FakeDb,
  listener: undefined as ((event: string, session: unknown) => void) | undefined,
  auth: {
    onAuthStateChange: (callback: (event: string, session: unknown) => void) => {
      h.listener = callback
      return { data: { subscription: { unsubscribe: () => {} } } }
    },
    signOut: async () => ({ error: null }),
  },
}))

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  getSupabase: () => fakeClient(h.db, h.auth),
}))

const session = { user: { id: 'u1', email: 'ana@exemplo.test' } } as unknown as Session
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc'

function signedInAt(path: string) {
  const view = renderApp(path)
  act(() => h.listener?.('SIGNED_IN', session))
  return view
}

/** Navegador com Web Push. `answer` é a resposta da pessoa ao pedido de permissão. */
function fakePush(permission: NotificationPermission, answer: NotificationPermission = 'granted') {
  const device = { subscribed: false, asked: 0, serviceWorker: new EventTarget() }
  const subscription = {
    endpoint: ENDPOINT,
    toJSON: () => ({ keys: { p256dh: 'chave', auth: 'segredo' } }),
    unsubscribe: async () => {
      device.subscribed = false
      return true
    },
  }
  const registration = {
    pushManager: {
      getSubscription: async () => (device.subscribed ? subscription : null),
      subscribe: async () => {
        device.subscribed = true
        return subscription
      },
    },
  }
  Object.assign(device.serviceWorker, {
    ready: Promise.resolve(registration),
    getRegistration: async () => registration,
  })
  const notification = {
    permission,
    requestPermission: async () => {
      device.asked += 1
      notification.permission = answer
      return answer
    },
  }
  vi.stubGlobal('PushManager', function PushManager() {})
  vi.stubGlobal('Notification', notification)
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: device.serviceWorker })
  return device
}

const calls = (table: string) => h.db.calls.filter((c) => c.table === table)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(CAL_NOW)
  localStorage.clear()
  useWorkspaceFilterStore.setState({ filter: 'all' })
  useToastStore.setState({ toasts: [] })
  h.db = createFakeDb()
  seedCalendar(h.db)
  h.db.functions.reminders = (body) =>
    (body as { action: string }).action === 'key' ? { publicKey: 'BAAA' } : { sent: 1 }
  h.db.rpc.push_subscribe = () => null
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

describe('lembrete na tarefa', () => {
  const open = async (patch: Record<string, unknown>) => {
    const row = addTask(h.db, { id: 't-lembrete', title: 'Ligar para o banco', ...patch })
    signedInAt('/tarefas?tarefa=t-lembrete')
    return { row, field: await screen.findByLabelText('Lembrete') }
  }

  it('grava os minutos e só pede a permissão no toque em "Ligar avisos"', async () => {
    const device = fakePush('default')
    const user = userEvent.setup()
    const { row, field } = await open({ due_at: '2026-12-21T17:00:00Z', has_time: true })
    expect(screen.queryByText(/Os avisos estão desligados/)).not.toBeInTheDocument()

    await user.selectOptions(field, '30 minutos antes')
    await waitFor(() => expect(row.remind_before).toBe(30))
    expect(device.asked).toBe(0)

    await user.click(await screen.findByRole('button', { name: 'Ligar avisos' }))
    await waitFor(() => expect(calls('rpc:push_subscribe')).toHaveLength(1))
    expect(calls('rpc:push_subscribe')[0]?.payload).toEqual({
      p_endpoint: ENDPOINT,
      p_p256dh: 'chave',
      p_auth: 'segredo',
    })
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Ligar avisos' })).not.toBeInTheDocument(),
    )

    await user.selectOptions(field, 'Sem lembrete')
    await waitFor(() => expect(row.remind_before).toBeNull())
  })

  it('segundo lembrete: aparece depois do primeiro e só grava o que mudou', async () => {
    fakePush('granted')
    const user = userEvent.setup()
    const { row, field } = await open({ due_at: '2026-12-22T17:00:00Z', has_time: true })
    expect(screen.queryByLabelText('Segundo lembrete')).not.toBeInTheDocument()

    await user.selectOptions(field, '1 dia antes')
    const second = await screen.findByLabelText('Segundo lembrete')
    expect(within(second).queryByRole('option', { name: '1 dia antes' })).not.toBeInTheDocument()
    await user.selectOptions(second, '5 minutos antes')
    await waitFor(() => expect(row).toMatchObject({ remind_before: 1440, remind_before_2: 5 }))
    expect(calls('tasks').findLast((c) => c.op === 'update')?.payload).not.toHaveProperty('remind_before')

    // Tirar o primeiro deixa o outro no lugar dele.
    await user.selectOptions(screen.getByLabelText('Lembrete'), 'Sem lembrete')
    await waitFor(() => expect(row).toMatchObject({ remind_before: 5, remind_before_2: null }))
  })

  it('um dos dois horários já passou: diz que só o outro avisa', async () => {
    fakePush('granted').subscribed = true
    // CAL_NOW é 9h; a tarefa é às 9h20.
    await open({ due_at: '2026-12-21T12:20:00Z', has_time: true, remind_before: 30, remind_before_2: 5 })
    expect(await screen.findByText(/Um dos horários já passou/)).toBeInTheDocument()
  })

  it('permissão negada: explica como liberar', async () => {
    fakePush('default', 'denied')
    const user = userEvent.setup()
    await open({ due_at: '2026-12-22T00:00:00Z', remind_before: 0 })
    await user.click(await screen.findByRole('button', { name: 'Ligar avisos' }))
    expect(await screen.findByText(/Os avisos estão bloqueados/)).toBeInTheDocument()
    expect(calls('rpc:push_subscribe')).toHaveLength(0)
  })

  it('avisa quando o horário já passou e pede prazo quando não há', async () => {
    fakePush('granted')
    // CAL_NOW é 9h; o aviso seria às 8h30.
    await open({ due_at: '2026-12-21T12:00:00Z', has_time: true, remind_before: 30 })
    expect(await screen.findByText(/Esse horário já passou/)).toBeInTheDocument()
  })

  it('sem dia não há campo, e a tela diz como ter lembrete', async () => {
    addTask(h.db, { id: 't-lembrete', title: 'Ligar para o banco' })
    signedInAt('/tarefas?tarefa=t-lembrete')
    expect(await screen.findByText(/Com um dia marcado, dá para repetir e ter lembrete/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Lembrete')).not.toBeInTheDocument()
  })
})

describe('lembrete no evento', () => {
  it('evento de dia inteiro conta a partir das 9h', async () => {
    fakePush('default')
    const user = userEvent.setup()
    const row = addEvent(h.db, {
      title: 'Viagem',
      all_day: true,
      starts_on: '2026-12-24',
      ends_on: '2026-12-24',
    })
    signedInAt(`/agenda?dia=2026-12-24&evento=${String(row.id)}`)
    const form = await screen.findByRole('dialog', { name: 'Editar evento, Pessoal' })
    await user.selectOptions(within(form).getByLabelText('Lembrete'), '1 dia antes, às 9:00')
    await user.selectOptions(within(form).getByLabelText('Segundo lembrete'), 'No dia, às 9:00')
    await waitFor(() => expect(row).toMatchObject({ remind_before: 1440, remind_before_2: 0 }))
  })
})

describe('Preferências', () => {
  it('liga, testa e desliga este aparelho', async () => {
    const device = fakePush('default')
    const user = userEvent.setup()
    signedInAt('/preferencias')
    const section = await screen.findByRole('region', { name: 'Lembretes' })
    const toggle = await within(section).findByRole('switch', { name: 'Avisar neste aparelho' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    await user.click(toggle)
    await user.click(await within(section).findByRole('button', { name: 'Enviar um teste' }))
    expect(await screen.findByText('Aviso de teste enviado')).toBeInTheDocument()

    await user.click(within(section).getByRole('switch'))
    await waitFor(() => expect(device.subscribed).toBe(false))
    expect(calls('push_subscriptions').at(-1)).toMatchObject({ op: 'delete' })
  })

  it('falha ao ligar: avisa e continua desligado', async () => {
    const device = fakePush('default')
    h.db.rpc.push_subscribe = () => {
      throw new Error('banco')
    }
    const user = userEvent.setup()
    signedInAt('/preferencias')
    await user.click(await screen.findByRole('switch', { name: 'Avisar neste aparelho' }))
    expect(await screen.findByText('Não deu para ligar os avisos')).toBeInTheDocument()
    expect(device.subscribed).toBe(false)
    expect(screen.getByRole('switch', { name: 'Avisar neste aparelho' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
  })

  it('no iPhone fora do app instalado, ensina a instalar', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0)')
    signedInAt('/preferencias')
    expect(await screen.findByText(/Adicionar à Tela de Início/)).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Avisar neste aparelho' })).not.toBeInTheDocument()
    vi.restoreAllMocks()
  })
})

it('sair da conta desliga os avisos deste aparelho', async () => {
  const device = fakePush('granted')
  device.subscribed = true
  await signOut()
  expect(device.subscribed).toBe(false)
})

it('tocar na notificação com o app aberto leva ao item', async () => {
  const device = fakePush('granted')
  addTask(h.db, { id: 't-aberta', title: 'Pagar o boleto' })
  const { router } = signedInAt('/')
  await screen.findByRole('navigation', { name: /principal/i }).catch(() => null)
  act(() => {
    device.serviceWorker.dispatchEvent(
      new MessageEvent('message', { data: { type: 'abrir', url: '/tarefas?tarefa=t-aberta' } }),
    )
  })
  await waitFor(() => expect(router.state.location.search).toBe('?tarefa=t-aberta'))
})
