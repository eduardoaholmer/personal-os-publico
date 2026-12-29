import { type ServerConfig } from './config.ts'
import { restRpc } from './store.ts'
import { type Device, type VapidKeys } from './webpush.ts'

/** Um aviso vencido, já reservado para esta rodada. */
export type DueReminder = {
  source_type: 'task' | 'event' | 'habit' | 'bill' | 'invoice' | 'thaw'
  source_id: string
  /** Primeiro ou segundo lembrete do item. */
  slot: 1 | 2
  title: string
  /** Só no aviso do congelador: a refeição do prato. */
  meal?: string | null
  /** Instante do item com hora. */
  at: string | null
  /** Dia (YYYY-MM-DD) do item sem hora. */
  day: string | null
  timed: boolean
  time_zone: string
  devices: Device[]
}

export type ReminderStore = {
  syncSecret(): Promise<string>
  claim(limit: number): Promise<DueReminder[]>
  release(reminder: DueReminder): Promise<void>
  devices(userId: string): Promise<Device[]>
  forget(ids: string[]): Promise<void>
  /** O par guardado; com `candidate`, guarda esse se ainda não houver nenhum. */
  keys(candidate?: VapidKeys): Promise<VapidKeys | null>
}

export function createReminderStore(fetchFn: typeof fetch, config: ServerConfig): ReminderStore {
  const rpc = restRpc(fetchFn, config)
  return {
    async syncSecret() {
      return (await rpc<{ sync_secret: string }>('gcal_server_secrets')).sync_secret
    },
    claim: (limit) => rpc<DueReminder[]>('reminders_claim', { p_limit: limit }),
    async release(reminder) {
      await rpc('reminders_release', {
        p_type: reminder.source_type,
        p_id: reminder.source_id,
        p_slot: reminder.slot,
      })
    },
    devices: (userId) => rpc<Device[]>('push_devices', { p_user: userId }),
    async forget(ids) {
      if (ids.length > 0) await rpc('push_forget', { p_ids: ids })
    },
    keys: (candidate) => rpc<VapidKeys | null>('push_server_keys', candidate ? { p_new: candidate } : {}),
  }
}
