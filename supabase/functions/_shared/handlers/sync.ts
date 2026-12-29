import { json } from '../http.ts'
import { createMirror, type MirrorDeps } from '../mirror.ts'
import { timingSafeEqual } from '../state.ts'

export type SyncDeps = MirrorDeps

export function createSyncHandler(deps: SyncDeps) {
  const { store } = deps
  const mirror = createMirror(deps)
  const encoder = new TextEncoder()

  return async function handle(req: Request): Promise<Response> {
    if (req.method !== 'POST') return json({ error: 'rota' }, 404)
    const { syncSecret } = await store.secrets()
    const given = encoder.encode(req.headers.get('x-sync-secret') ?? '')
    if (!syncSecret || !timingSafeEqual(given, encoder.encode(syncSecret)))
      return json({ error: 'segredo' }, 401)

    const body = (await req.json().catch(() => ({}))) as {
      action?: string
      user_id?: string
      source_type?: string
      source_id?: string
    }
    if (body.action === 'retry') return json(await mirror.round())
    if (body.user_id && body.source_id && (body.source_type === 'task' || body.source_type === 'event'))
      return json(await mirror.run([{ userId: body.user_id, type: body.source_type, id: body.source_id }]))
    return json({ error: 'pedido' }, 400)
  }
}
