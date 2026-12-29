import { describe, expect, it } from 'vitest'

import { eventMove, eventResize, minutesAt, taskMove, untimed } from './move'
import { HOUR_PX } from './week'

const TZ = 'America/Sao_Paulo'

describe('arrastar na grade', () => {
  it('encaixa de 15 em 15 minutos, a partir da primeira hora visível', () => {
    expect(minutesAt(0, 7)).toBe(7 * 60)
    expect(minutesAt(HOUR_PX * 1.5, 7)).toBe(8 * 60 + 30)
    expect(minutesAt(HOUR_PX * 1.6, 7)).toBe(8 * 60 + 30)
    expect(minutesAt(HOUR_PX * 1.7, 7)).toBe(8 * 60 + 45)
  })

  it('não sai do dia', () => {
    expect(minutesAt(-HOUR_PX * 10, 7)).toBe(0)
    expect(minutesAt(HOUR_PX * 40, 7)).toBe(23 * 60 + 45)
  })

  it('tarefa ganha dia e horário no fuso do perfil', () => {
    expect(taskMove('2026-12-22', 14 * 60 + 15, TZ)).toEqual({
      due_at: '2026-12-22T17:15:00.000Z',
      has_time: true,
    })
  })

  it('evento muda de dia e mantém a duração', () => {
    const event = { starts_at: '2026-12-21T13:00:00+00:00', ends_at: '2026-12-21T14:30:00+00:00' }
    expect(eventMove(event, '2026-12-23', 9 * 60, TZ)).toEqual({
      starts_at: '2026-12-23T12:00:00.000Z',
      ends_at: '2026-12-23T13:30:00.000Z',
    })
    expect(eventMove({ starts_at: null, ends_at: null }, '2026-12-23', 540, TZ)).toBeNull()
  })
  it('esticar muda só o fim, com pelo menos quinze minutos e sem passar do dia', () => {
    const event = { starts_at: '2026-12-21T13:00:00+00:00', ends_at: '2026-12-21T14:00:00+00:00' }
    expect(eventResize(event, '2026-12-21', 12 * 60, TZ)).toEqual({ ends_at: '2026-12-21T15:00:00.000Z' })
    expect(eventResize(event, '2026-12-21', 8 * 60, TZ)).toEqual({ ends_at: '2026-12-21T13:15:00.000Z' })
    expect(eventResize(event, '2026-12-21', 24 * 60, TZ)).toEqual({ ends_at: '2026-12-22T02:45:00.000Z' })
    expect(eventResize({ starts_at: null, ends_at: null }, '2026-12-21', 540, TZ)).toBeNull()
  })

  it('tirar o horário mantém o dia', () => {
    expect(untimed('2026-12-22')).toEqual({ due_at: '2026-12-22T00:00:00.000Z', has_time: false })
  })
})
