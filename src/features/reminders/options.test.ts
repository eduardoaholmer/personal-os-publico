import { describe, expect, it } from 'vitest'

import { changeReminder, reminderAt, reminderLabel, reminderOptions, reminderValues } from './options'

describe('opções de lembrete', () => {
  it('com hora, fala em minutos, horas e dias antes', () => {
    expect(reminderOptions(true, null).map((o) => o.label)).toEqual([
      'Na hora',
      '5 minutos antes',
      '10 minutos antes',
      '30 minutos antes',
      '1 hora antes',
      '1 dia antes',
    ])
    expect(reminderLabel(120, true)).toBe('2 horas antes')
  })

  it('sem hora, conta a partir das 9h', () => {
    expect(reminderOptions(false, null).map((o) => o.label)).toEqual([
      'No dia, às 9:00',
      '1 dia antes, às 9:00',
      '2 dias antes, às 9:00',
    ])
    expect(reminderLabel(30, false)).toBe('No dia, às 8:30')
    expect(reminderLabel(600, false)).toBe('1 dia antes, às 23:00')
  })

  it('mantém na lista um valor que não é padrão', () => {
    expect(reminderOptions(false, 30).at(-1)).toEqual({ value: 30, label: 'No dia, às 8:30' })
  })

  it('calcula o instante no fuso do perfil', () => {
    const tz = 'America/Sao_Paulo'
    expect(reminderAt({ at: '2026-12-22T17:00:00Z' }, 30, tz).toISOString()).toBe('2026-12-22T16:30:00.000Z')
    expect(reminderAt({ day: '2026-12-22' }, 1440, tz).toISOString()).toBe('2026-12-21T12:00:00.000Z')
  })

  it('troca um dos dois lembretes sem deixar buraco nem repetição', () => {
    const pair = { remind_before: 1440, remind_before_2: 10 }
    expect(changeReminder(pair, 2, '30')).toEqual({ remind_before: 1440, remind_before_2: 30 })
    expect(changeReminder(pair, 2, '')).toEqual({ remind_before: 1440, remind_before_2: null })
    // Sem o primeiro, o segundo passa para o lugar dele.
    expect(changeReminder(pair, 1, '')).toEqual({ remind_before: 10, remind_before_2: null })
    expect(changeReminder(pair, 1, '10')).toEqual({ remind_before: 10, remind_before_2: null })
    expect(changeReminder(pair, 1, '0')).toEqual({ remind_before: 0, remind_before_2: 10 })
    expect(reminderValues({ remind_before: 0, remind_before_2: null })).toEqual([0])
  })
})
