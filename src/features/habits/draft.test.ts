import { describe, expect, it } from 'vitest'

import { goalDraft, habitDraft, readCounts, readGoal, readHabit } from './draft'

describe('hábito', () => {
  const draft = habitDraft({
    name: ' Ler ',
    frequency: 'daily',
    source: 'manual',
    remind_at: null,
    workspace_id: 'w1',
  })
  it('lê os três tipos de frequência', () => {
    const frequency = (patch: Partial<typeof draft>) => {
      const result = readHabit({ ...draft, ...patch })
      return 'fields' in result ? result.fields.frequency : result.errors
    }
    expect(frequency({})).toBe('daily')
    expect(frequency({ kind: 'days', days: [5, 1, 3] })).toBe('days:135')
    expect(frequency({ kind: 'days', days: [] })).toEqual({ days: 'Escolha pelo menos um dia.' })
    expect(frequency({ kind: 'week', times: 4 })).toBe('week:4')
  })

  it('limpa o nome e deixa o lembrete opcional', () => {
    expect(readHabit(draft)).toMatchObject({ fields: { name: 'Ler', remind_at: null, workspace_id: 'w1' } })
    expect(readHabit({ ...draft, remindAt: '07:30' })).toMatchObject({ fields: { remind_at: '07:30' } })
    expect(readHabit({ ...draft, name: '  ' })).toMatchObject({ errors: { name: expect.any(String) } })
  })
})

describe('meta', () => {
  const draft = { ...goalDraft(undefined, '2026-12-22'), name: 'Ler 12 livros', target: '12' }
  it('nasce valendo o ano inteiro; sem data final também vale', () => {
    expect(readGoal(draft)).toEqual({
      fields: { name: 'Ler 12 livros', target: 12, starts_on: '2026-01-01', ends_on: '2026-12-31' },
    })
    expect(readGoal({ ...draft, endsOn: '' })).toMatchObject({ fields: { ends_on: null } })
  })

  it('recusa número e período sem sentido', () => {
    for (const target of ['', '0', '1,5', 'doze'])
      expect(readGoal({ ...draft, target })).toMatchObject({ errors: { target: expect.any(String) } })
    expect(readGoal({ ...draft, endsOn: '2025-12-31' })).toMatchObject({
      errors: { endsOn: expect.any(String) },
    })
  })

  it('sabe o que a meta conta', () => {
    expect(readCounts('workouts')).toEqual({ source: 'workouts', habit_id: null, project_id: null })
    expect(readCounts('habit:h1')).toEqual({ source: 'habit', habit_id: 'h1', project_id: null })
    expect(readCounts('project:p1')).toEqual({ source: 'project', habit_id: null, project_id: 'p1' })
  })
})
