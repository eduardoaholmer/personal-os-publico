import { describe, expect, it } from 'vitest'

import { newTaskRow } from './api'
import { type Task } from './types'
import { dayTasks, FIRST_SHIFT, nextTaskWhen, quickDays, twoWeeks, waitingText } from './weeks'

const SP = 'America/Sao_Paulo'
const day = (key: string) => `${key}T00:00:00.000Z`
const task = (title: string, patch: Partial<Task>): Task => ({
  ...newTaskRow({ id: title, workspace_id: 'w1', title }),
  ...patch,
})
const titles = (list: Task[]) => list.map((t) => t.title)

describe('faixa de duas semanas', () => {
  it('começa no primeiro dia da semana de hoje e anda uma semana por vez', () => {
    // Quarta, 23 dez 2026.
    const days = twoWeeks('2026-12-23', 1)
    expect(days).toHaveLength(14)
    expect([days[0], days[13]]).toEqual(['2026-12-21', '2027-01-03'])
    expect(twoWeeks('2026-12-23', 1, 1)[0]).toBe('2026-12-28')
    // Semana que começa no domingo, e o próprio primeiro dia.
    expect(twoWeeks('2026-12-23', 0)[0]).toBe('2026-12-20')
    expect(twoWeeks('2026-12-21', 1)[0]).toBe('2026-12-21')
    expect(twoWeeks('2026-12-27', 1)[0]).toBe('2026-12-21')
  })

  it('para trás, não passa do que o app guarda das feitas (15 dias)', () => {
    for (const today of twoWeeks('2026-12-23', 1).slice(0, 7)) {
      const oldest = twoWeeks(today, 1, FIRST_SHIFT)[0] as string
      expect((Date.parse(today) - Date.parse(oldest)) / 86_400_000).toBeLessThan(15)
    }
  })

  it('a feita conta no dia em que foi feita, a aberta no dia do prazo', () => {
    const tasks = [
      // Feita às 22h de 22 dez em São Paulo (já 23 dez em UTC), com prazo de outro dia.
      task('Feita', { due_at: day('2026-12-30'), completed_at: '2026-12-23T01:00:00Z', status: 'done' }),
      task('Atrasada', { due_at: day('2026-12-22') }),
      task('Hoje', { due_at: '2026-12-23T23:00:00Z', has_time: true }),
      task('Sem data', {}),
    ]
    const on = (key: string) => {
      const { done, open } = dayTasks(tasks, key, SP)
      return [titles(done), titles(open)]
    }
    expect(on('2026-12-22')).toEqual([['Feita'], ['Atrasada']])
    expect(on('2026-12-23')).toEqual([[], ['Hoje']])
    expect(on('2026-12-30')).toEqual([[], []])
  })
})

describe('para onde adiar', () => {
  const labels = (today: string) => quickDays(today).map((d) => `${d.label} ${d.day.slice(8)}`)

  it('hoje, amanhã, sábado e segunda, sem repetir dia', () => {
    expect(labels('2026-12-23')).toEqual(['Hoje 23', 'Amanhã 24', 'Sábado 26', 'Segunda 28'])
    // Sexta: amanhã já é sábado. Sábado: só falta a segunda. Domingo: amanhã já é segunda.
    expect(labels('2026-12-25')).toEqual(['Hoje 25', 'Amanhã 26', 'Segunda 28'])
    expect(labels('2026-12-26')).toEqual(['Hoje 26', 'Amanhã 27', 'Segunda 28'])
    expect(labels('2026-12-27')).toEqual(['Hoje 27', 'Amanhã 28', 'Sábado 02'])
  })
})

describe('textos', () => {
  it('a próxima tarefa depois de hoje', () => {
    const tasks = [
      task('Hoje', { due_at: day('2026-12-23') }),
      task('Feita', { due_at: day('2026-12-24'), completed_at: '2026-12-23T12:00:00Z' }),
      task('Dia', { due_at: day('2026-12-24') }),
      task('Hora', { due_at: '2026-12-24T13:00:00Z', has_time: true }),
    ]
    expect(nextTaskWhen(tasks, '2026-12-23', SP)).toBe('amanhã, 10:00')
    expect(nextTaskWhen(tasks.slice(0, 3), '2026-12-23', SP)).toBe('amanhã')
    expect(nextTaskWhen(tasks.slice(0, 2), '2026-12-23', SP)).toBeNull()
  })

  it('há quanto tempo a tarefa sem data espera', () => {
    const since = (created_at: string) => waitingText({ created_at }, '2026-12-23', SP)
    expect(since('2026-12-23T12:00:00Z')).toBe('nova')
    // 23h de 22 dez em São Paulo.
    expect(since('2026-12-23T02:00:00Z')).toBe('há 1 dia')
    expect(since('2026-11-19T12:00:00Z')).toBe('há 34 dias')
  })
})
