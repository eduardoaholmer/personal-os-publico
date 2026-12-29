import { describe, expect, it } from 'vitest'

import { type Milestone, type Project } from '@/features/projects'
import { type Task } from '@/features/tasks'

import { busyMinutes, itemsForDay, type Sources, unscheduledTasks, waitingTasks } from './items'
import { type CalendarEvent, type GoogleEvent } from './types'

const TZ = 'America/Sao_Paulo'

const event = (patch: Partial<CalendarEvent>) =>
  ({
    id: 'e',
    workspace_id: 'w1',
    title: 'Evento',
    all_day: false,
    starts_at: null,
    ends_at: null,
    starts_on: null,
    ends_on: null,
    location: '',
    notes: '',
    deleted_at: null,
    ...patch,
  }) as CalendarEvent
const task = (patch: Partial<Task>) =>
  ({
    id: 't',
    workspace_id: 'w1',
    title: 'Tarefa',
    due_at: null,
    has_time: false,
    completed_at: null,
    deleted_at: null,
    parent_id: null,
    position: 0,
    ...patch,
  }) as Task
const google = (patch: Partial<GoogleEvent>) =>
  ({
    id: 'g',
    calendarId: 'c1',
    title: 'Do Google',
    allDay: false,
    start: '',
    end: '',
    location: '',
    color: '#4285f4',
    htmlLink: '',
    ...patch,
  }) as GoogleEvent

function sources(patch: Partial<Sources>): Sources {
  return {
    timeZone: TZ,
    events: [],
    tasks: [],
    milestones: [],
    projects: [],
    google: [],
    inScope: () => true,
    showGoogle: true,
    ...patch,
  }
}

describe('itens de um dia', () => {
  it('evento com hora vira bloco em minutos locais, cortado na meia-noite', () => {
    const s = sources({
      events: [
        event({
          id: 'a',
          title: 'Dentista',
          starts_at: '2026-12-21T13:00:00Z',
          ends_at: '2026-12-21T14:00:00Z',
        }),
        event({
          id: 'b',
          title: 'Festa',
          starts_at: '2026-12-21T02:00:00Z',
          ends_at: '2026-12-21T04:00:00Z',
        }),
      ],
    })
    const monday = itemsForDay('2026-12-21', s).timed
    expect(monday.map((i) => [i.title, i.start, i.end])).toEqual([
      ['Festa', 0, 60],
      ['Dentista', 600, 660],
    ])
    expect(itemsForDay('2026-12-20', s).timed.map((i) => [i.title, i.start, i.end])).toEqual([
      ['Festa', 1380, 1440],
    ])
  })

  it('dia inteiro aparece em cada dia do intervalo, na faixa do topo', () => {
    const s = sources({
      events: [
        event({ id: 'f', title: 'Viagem', all_day: true, starts_on: '2026-12-21', ends_on: '2026-12-22' }),
      ],
    })
    expect(itemsForDay('2026-12-22', s).chips.map((c) => c.title)).toEqual(['Viagem'])
    expect(itemsForDay('2026-12-23', s).chips).toEqual([])
  })

  it('tarefa com horário ocupa 30 minutos; sem horário vai para os prazos', () => {
    const s = sources({
      tasks: [
        task({ id: 'x', title: 'Ligar', due_at: '2026-12-21T15:00:00Z', has_time: true }),
        task({ id: 'y', title: 'Pagar fatura', due_at: '2026-12-21T00:00:00Z' }),
        task({
          id: 'z',
          title: 'Feita',
          due_at: '2026-12-21T16:00:00Z',
          has_time: true,
          completed_at: '2026-12-21T16:10:00Z',
        }),
      ],
    })
    const day = itemsForDay('2026-12-21', s)
    expect(day.timed.map((i) => [i.title, i.start, i.end, i.done])).toEqual([
      ['Ligar', 720, 750, false],
      ['Feita', 780, 810, true],
    ])
    expect(day.chips.map((c) => [c.kind, c.title])).toEqual([['task', 'Pagar fatura']])
  })

  it('marcos com data entram nos prazos com o projeto', () => {
    const s = sources({
      projects: [{ id: 'p1', workspace_id: 'w1', name: 'Site novo', deleted_at: null } as Project],
      milestones: [
        {
          id: 'm1',
          project_id: 'p1',
          name: 'Entrega',
          due_on: '2026-12-21',
          completed_at: null,
          deleted_at: null,
        } as Milestone,
      ],
    })
    const [chip] = itemsForDay('2026-12-21', s).chips
    expect(chip).toMatchObject({
      kind: 'milestone',
      title: 'Entrega',
      projectName: 'Site novo',
      workspaceId: 'w1',
    })
  })

  it('Google só aparece em "Todos os espaços"; o filtro vale para o resto', () => {
    const base = {
      events: [
        event({
          id: 'a',
          workspace_id: 'w2',
          starts_at: '2026-12-21T13:00:00Z',
          ends_at: '2026-12-21T14:00:00Z',
        }),
      ],
      google: [
        google({ id: 'g1', start: '2026-12-21T15:00:00Z', end: '2026-12-21T16:00:00Z' }),
        google({ id: 'g2', allDay: true, start: '2026-12-21', end: '2026-12-21' }),
      ],
    }
    const all = itemsForDay('2026-12-21', sources(base))
    expect(all.timed.map((i) => i.kind)).toEqual(['event', 'google'])
    expect(all.chips.map((c) => c.kind)).toEqual(['google'])

    const filtered = itemsForDay(
      '2026-12-21',
      sources({ ...base, inScope: (id) => id === 'w1', showGoogle: false }),
    )
    expect(filtered.timed).toEqual([])
    expect(filtered.chips).toEqual([])
  })
})

describe('tempo ocupado', () => {
  it('soma os eventos com horário sem contar duas vezes o que se sobrepõe, e deixa as tarefas de fora', () => {
    const s = sources({
      events: [
        event({ id: 'a', starts_at: '2026-12-21T12:00:00Z', ends_at: '2026-12-21T13:00:00Z' }),
        event({ id: 'b', starts_at: '2026-12-21T12:30:00Z', ends_at: '2026-12-21T14:00:00Z' }),
        event({ id: 'c', starts_at: '2026-12-21T18:00:00Z', ends_at: '2026-12-21T18:30:00Z' }),
        event({ id: 'd', all_day: true, starts_on: '2026-12-21', ends_on: '2026-12-21' }),
      ],
      tasks: [task({ id: 'x', due_at: '2026-12-21T20:00:00Z', has_time: true })],
    })
    expect(busyMinutes(itemsForDay('2026-12-21', s))).toBe(150)
    expect(busyMinutes(itemsForDay('2026-12-22', s))).toBe(0)
  })
})

describe('o que espera um horário', () => {
  it('as sem data: lista as abertas sem prazo, sem subtarefas, na ordem da lista', () => {
    const list = unscheduledTasks(
      [
        task({ id: 'b', title: 'B', position: 2 }),
        task({ id: 'a', title: 'A', position: 1 }),
        task({ id: 'c', title: 'Com prazo', due_at: '2026-12-21T00:00:00Z' }),
        task({ id: 'd', title: 'Feita', completed_at: '2026-12-20T10:00:00Z' }),
        task({ id: 'e', title: 'Sub', parent_id: 'a' }),
        task({ id: 'f', title: 'Outro espaço', workspace_id: 'w2' }),
      ],
      (id) => id === 'w1',
    )
    expect(list.map((t) => t.id)).toEqual(['a', 'b'])
  })

  it('"Para encaixar" começa pelas atrasadas, da mais antiga; a de hoje ainda não atrasou', () => {
    const list = waitingTasks(
      [
        task({ id: 'solta', position: 1 }),
        task({ id: 'ontem', due_at: '2026-12-20T00:00:00Z' }),
        task({ id: 'hoje', due_at: '2026-12-21T00:00:00Z' }),
        task({ id: 'antiga', due_at: '2026-12-10T15:00:00Z', has_time: true }),
        task({ id: 'feita', due_at: '2026-12-10T00:00:00Z', completed_at: '2026-12-10T10:00:00Z' }),
        task({ id: 'sub', due_at: '2026-12-10T00:00:00Z', parent_id: 'antiga' }),
        task({ id: 'outro', due_at: '2026-12-10T00:00:00Z', workspace_id: 'w2' }),
      ],
      (id) => id === 'w1',
      '2026-12-21',
      TZ,
    )
    expect(list.map((t) => t.id)).toEqual(['antiga', 'ontem', 'solta'])
  })
})
