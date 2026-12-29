import { GoogleError } from './google.ts'
import { type FinishResult, type LinkRow } from './store.ts'

export const MAX_ATTEMPTS = 8
const STEPS_MINUTES = [1, 5, 15, 60, 240]

/** Minutos até a próxima tentativa depois de `attempts` falhas seguidas. */
export function delayMinutes(attempts: number): number {
  return STEPS_MINUTES[Math.min(Math.max(attempts, 1), STEPS_MINUTES.length) - 1] ?? 240
}

/** O motivo que aparece no painel da tarefa: "! Não foi para a agenda: <motivo>". */
export function plainError(error: unknown): string {
  if (!(error instanceof GoogleError)) return 'Não deu para falar com o Google'
  if (
    error.status === 429 ||
    error.reason === 'rateLimitExceeded' ||
    error.reason === 'userRateLimitExceeded'
  )
    return 'O Google pediu uma pausa'
  if (error.status === 403) return 'Sem permissão para escrever nessa agenda'
  if (error.status === 404) return 'A agenda escolhida não existe mais'
  if (error.status >= 500) return 'O Google Agenda não respondeu'
  return 'O Google recusou o evento'
}

export function failure(link: LinkRow, error: unknown, now: number): FinishResult {
  const attempts = link.attempts + 1
  const message = plainError(error)
  if (attempts >= MAX_ATTEMPTS)
    return { outcome: 'failed', status: 'error', error: message, attempts, next_attempt_at: null }
  return {
    outcome: 'failed',
    status: link.status === 'removing' ? 'removing' : 'pending',
    error: message,
    attempts,
    next_attempt_at: new Date(now + delayMinutes(attempts) * 60_000).toISOString(),
  }
}
