// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { delayMinutes, failure, MAX_ATTEMPTS, plainError } from './backoff.ts'
import { GoogleError } from './google.ts'
import { type LinkRow } from './store.ts'

const NOW = Date.parse('2026-12-21T12:00:00.000Z')
const link = (patch: Partial<LinkRow> = {}): LinkRow => ({
  user_id: 'u1',
  source_type: 'task',
  source_id: 't1',
  status: 'pending',
  google_calendar_id: null,
  google_event_id: null,
  attempts: 0,
  next_attempt_at: null,
  error: null,
  mirror: null,
  conflict: null,
  detached_days: [],
  updated_at: '2026-12-21T11:59:00Z',
  ...patch,
})

describe('espera entre tentativas', () => {
  it('1, 5, 15, 60 e depois 240 minutos', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(delayMinutes)).toEqual([1, 5, 15, 60, 240, 240, 240])
  })

  it('agenda a próxima tentativa e mantém o tipo do pedido', () => {
    expect(failure(link(), new GoogleError(503, 'backendError', 'x'), NOW)).toEqual({
      outcome: 'failed',
      status: 'pending',
      error: 'O Google Agenda não respondeu',
      attempts: 1,
      next_attempt_at: '2026-12-21T12:01:00.000Z',
    })
    expect(failure(link({ status: 'removing', attempts: 2 }), new Error('rede'), NOW)).toMatchObject({
      status: 'removing',
      attempts: 3,
      next_attempt_at: '2026-12-21T12:15:00.000Z',
    })
  })

  it(`depois de ${MAX_ATTEMPTS} tentativas, para e espera "Tentar de novo"`, () => {
    expect(failure(link({ attempts: MAX_ATTEMPTS - 1 }), new Error('rede'), NOW)).toEqual({
      outcome: 'failed',
      status: 'error',
      error: 'Não deu para falar com o Google',
      attempts: MAX_ATTEMPTS,
      next_attempt_at: null,
    })
  })

  it('explica o erro em linguagem simples', () => {
    expect(plainError(new GoogleError(403, 'requiredAccessLevel', 'x'))).toBe(
      'Sem permissão para escrever nessa agenda',
    )
    expect(plainError(new GoogleError(403, 'rateLimitExceeded', 'x'))).toBe('O Google pediu uma pausa')
    expect(plainError(new GoogleError(404, 'notFound', 'x'))).toBe('A agenda escolhida não existe mais')
    expect(plainError(new GoogleError(400, 'invalid', 'x'))).toBe('O Google recusou o evento')
  })
})
