import { describe, expect, it } from 'vitest'

import { type Task } from '@/features/tasks'

import { googleEventUrl, taskWantsCalendar } from './links'

const task = (patch: Partial<Task>) =>
  ({
    id: 't1',
    due_at: '2026-12-21T15:00:00Z',
    has_time: true,
    calendar: null,
    pull_number: null,
    pull_answered: false,
    deleted_at: null,
    ...patch,
  }) as Task

describe('tarefa e agenda', () => {
  it('a exceção da tarefa vence o padrão', () => {
    expect(taskWantsCalendar(task({}), false)).toBe(false)
    expect(taskWantsCalendar(task({}), true)).toBe(true)
    expect(taskWantsCalendar(task({ calendar: 'on' }), false)).toBe(true)
    expect(taskWantsCalendar(task({ calendar: 'off' }), true)).toBe(false)
  })

  it('sem horário ou apagada nunca vai', () => {
    expect(taskWantsCalendar(task({ has_time: false, calendar: 'on' }), true)).toBe(false)
    expect(taskWantsCalendar(task({ due_at: null, calendar: 'on' }), true)).toBe(false)
    expect(taskWantsCalendar(task({ deleted_at: '2026-12-21T10:00:00Z', calendar: 'on' }), true)).toBe(false)
  })

  it('link do evento no Google', () => {
    expect(googleEventUrl('pos123', 'fam@group.calendar.google.com')).toBe(
      `https://www.google.com/calendar/event?eid=${btoa('pos123 fam@group.calendar.google.com').replace(/=+$/, '')}`,
    )
  })
})
