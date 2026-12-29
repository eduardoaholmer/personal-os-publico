import { describe, expect, it } from 'vitest'

import { type Milestone, type Project } from '@/features/projects'
import { type Task } from '@/features/tasks'
import { type Notice } from '@/lib/notice'

import { milestoneWhen, paceText, taskTag } from './labels'
import { milestoneNotices, stalledNotice, topNotices } from './notices'

const TODAY = '2026-12-23'
const ZONE = 'America/Sao_Paulo'
const project = (id: string, status = 'active') => ({ id, name: `Projeto ${id}`, status }) as Project
const milestone = (id: string, due_on: string | null) =>
  ({ id, name: `Marco ${id}`, due_on, project_id: 'p1' }) as Milestone
const task = (patch: Partial<Task>) =>
  ({
    id: 't1',
    title: 'Revisar o texto',
    status: 'todo',
    priority: 'medium',
    due_at: null,
    has_time: false,
    completed_at: null,
    project_id: null,
    updated_at: '2026-12-22T12:00:00Z',
    ...patch,
  }) as Task

describe('vale olhar', () => {
  it('o marco perto ou vencido avisa, com o que falta nele', () => {
    const open = [task({ project_id: 'p1' }), task({ id: 't2', project_id: 'p1' })]
    const list = (due: string | null, status?: string) =>
      milestoneNotices([{ project: project('p1', status), next: milestone('m1', due) }], open, TODAY)
    expect(list('2026-12-25')).toMatchObject([
      {
        text: 'Marco m1 vence em 2 dias',
        detail: 'Projeto p1, com 2 tarefas abertas',
        action: { to: '/projetos/p1' },
      },
    ])
    expect(list('2026-12-22')[0]?.text).toBe('Marco m1 venceu ontem')
    expect(list('2026-12-27')).toEqual([])
    expect(list(null)).toEqual([])
    expect(list('2026-12-25', 'paused')).toEqual([])
  })

  it('tarefa em andamento parada há uma semana avisa; com prazo ou mexida há pouco, não', () => {
    const idle = task({ status: 'doing', updated_at: '2026-12-10T12:00:00Z' })
    expect(stalledNotice([idle], TODAY, ZONE)).toMatchObject([
      { text: 'Revisar o texto: parada há 13 dias', action: { to: '/tarefas?tarefa=t1' } },
    ])
    const two = [
      idle,
      task({ id: 't2', title: 'Mais nova', status: 'review', updated_at: '2026-12-15T12:00:00Z' }),
    ]
    expect(stalledNotice(two, TODAY, ZONE)[0]).toMatchObject({
      text: '2 tarefas em andamento estão paradas',
      detail: 'A mais antiga há 13 dias: Revisar o texto',
    })
    expect(stalledNotice([{ ...idle, due_at: '2026-12-30T00:00:00Z' }], TODAY, ZONE)).toEqual([])
    expect(stalledNotice([{ ...idle, updated_at: '2026-12-20T12:00:00Z' }], TODAY, ZONE)).toEqual([])
    expect(stalledNotice([{ ...idle, status: 'todo' }], TODAY, ZONE)).toEqual([])
  })

  it('ficam os três mais próximos; o vencido vale como hoje', () => {
    const notice = (key: string, day: string): Notice => ({
      key,
      day,
      text: key,
      detail: '',
      action: { label: 'Ver', to: '/' },
    })
    const lists = [
      [notice('prova', '2027-01-12'), notice('comida', TODAY)],
      [notice('vencido', '2026-12-20')],
      [notice('marco', '2026-12-25')],
    ]
    expect(topNotices(lists, TODAY).map((n) => n.key)).toEqual(['comida', 'vencido', 'marco'])
  })
})

describe('textos curtos', () => {
  const NOW = new Date('2026-12-23T21:00:00Z') // 18:00 em São Paulo
  const tag = (patch: Partial<Task>) => taskTag(task(patch), { now: NOW, today: TODAY, timeZone: ZONE })

  it('a ponta da linha da tarefa', () => {
    expect(tag({ due_at: '2026-12-22T00:00:00Z' })).toEqual({ text: '! Venceu ontem', tone: 'late' })
    expect(tag({ due_at: '2026-12-20T00:00:00Z' }).text).toBe('! Venceu há 3 dias')
    expect(tag({ due_at: '2026-12-23T17:00:00Z', has_time: true })).toEqual({ text: '! 14:00', tone: 'late' })
    expect(tag({ due_at: '2026-12-24T00:15:00Z', has_time: true })).toEqual({ text: '21:15', tone: 'strong' })
    expect(tag({ due_at: '2026-12-23T00:00:00Z' }).text).toBe('Hoje')
    expect(tag({ due_at: '2026-12-23T00:00:00Z', priority: 'high' }).text).toBe('↑ Alta')
    expect(tag({ completed_at: '2026-12-23T12:00:00Z' }).text).toBe('✓ Feita')
    expect(tag({}).text).toBe('Sem data')
  })

  it('o ritmo e o próximo marco', () => {
    expect(paceText(14, 11)).toBe('↑ 3 a mais que nos 7 anteriores')
    expect(paceText(2, 5)).toBe('↓ 3 a menos que nos 7 anteriores')
    expect(paceText(2, 2)).toBe('O mesmo que nos 7 anteriores')
    expect(milestoneWhen('2026-12-25', TODAY)).toEqual({ text: '! em 2 dias', soon: true })
    expect(milestoneWhen('2026-12-22', TODAY).text).toBe('! venceu ontem')
    expect(milestoneWhen('2027-01-04', TODAY)).toEqual({ text: '4 jan 2027', soon: false })
  })
})
