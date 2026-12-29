import { describe, expect, it } from 'vitest'

import { conflictValue } from './conflicts'

const TZ = 'America/Sao_Paulo'
const show = (name: string, row: Record<string, unknown> | null) => conflictValue(name, row, TZ)

describe('valor de cada lado na escolha', () => {
  it('horário de evento, de dia inteiro e de tarefa', () => {
    expect(show('when', { starts_at: '2026-12-22T17:00:00Z', ends_at: '2026-12-22T18:30:00Z' })).toBe(
      '22 dez · 14:00–15:30',
    )
    expect(show('when', { all_day: true, starts_on: '2026-12-24', ends_on: '2026-12-24' })).toBe(
      '24 dez · dia inteiro',
    )
    expect(show('when', { all_day: true, starts_on: '2026-12-24', ends_on: '2026-12-26' })).toBe(
      '24 dez a 26 dez',
    )
    expect(show('when', { due_at: '2026-12-22T17:00:00Z', has_time: true })).toBe('22 dez · 14:00')
  })

  it('repetição com e sem fim', () => {
    const rule = 'FREQ=WEEKLY;BYDAY=TU'
    const open = show('repeat', { recurrence: rule, recurrence_until: null })
    expect(show('repeat', { recurrence: rule, recurrence_until: '2026-06-30' })).toBe(`${open} até 30 jun`)
    expect(show('repeat', { recurrence: null, recurrence_until: null })).toBe('Não se repete')
  })

  it('texto vazio, longo e o que o app não sabe representar', () => {
    expect(show('location', { location: ' ' })).toBe('Vazio')
    expect(show('notes', { notes: 'a\n\nb' })).toBe('a b')
    expect(show('notes', { notes: 'x'.repeat(200) })).toHaveLength(140)
    expect(show('title', null)).toBe('Sem título')
    expect(show('repeat', null)).toBe('Um formato que o app não tem')
  })
})
