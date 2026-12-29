import { describe, expect, it } from 'vitest'

import { type Task } from '@/features/tasks'

import { positionBetween, projectProgress } from './progress'
import { type Milestone } from './types'

const task = (patch: Partial<Task>): Task =>
  ({
    id: crypto.randomUUID(),
    project_id: 'p1',
    parent_id: null,
    completed_at: null,
    deleted_at: null,
    ...patch,
  }) as Task
const milestone = (patch: Partial<Milestone>): Milestone =>
  ({
    id: crypto.randomUUID(),
    project_id: 'p1',
    completed_at: null,
    deleted_at: null,
    position: 0,
    ...patch,
  }) as Milestone

describe('projectProgress', () => {
  it('com marcos, o progresso vem dos marcos', () => {
    const ms = [
      milestone({ name: 'A', position: 1, completed_at: '2026-12-01' }),
      milestone({ name: 'B', position: 2, completed_at: '2026-12-10' }),
      milestone({ name: 'C', position: 3 }),
      milestone({ name: 'D', position: 4 }),
    ]
    const ts = [task({ completed_at: '2026-12-01' }), task({})]
    const p = projectProgress('p1', ms, ts)
    expect(p).toMatchObject({
      percent: 50,
      basis: 'milestones',
      milestones: { done: 2, total: 4 },
      tasks: { done: 1, total: 2 },
    })
    expect(p.next?.name).toBe('C')
  })

  it('sem marcos, vem das tarefas (sem subtarefas nem lixeira)', () => {
    const ts = [
      task({ completed_at: '2026-12-01' }),
      task({}),
      task({}),
      task({ completed_at: '2026-12-02', parent_id: 'x' }),
      task({ completed_at: '2026-12-02', deleted_at: '2026-12-03' }),
      task({ project_id: 'outro', completed_at: '2026-12-01' }),
    ]
    expect(projectProgress('p1', [], ts)).toMatchObject({
      percent: 33,
      basis: 'tasks',
      tasks: { done: 1, total: 3 },
    })
  })

  it('projeto vazio fica em 0', () => {
    expect(projectProgress('p1', [], [])).toMatchObject({ percent: 0, basis: 'none' })
  })
})

describe('positionBetween', () => {
  it('fica entre os vizinhos ou passa da ponta', () => {
    expect(positionBetween(1, 2)).toBe(1.5)
    expect(positionBetween(undefined, 5)).toBe(4)
    expect(positionBetween(5, undefined)).toBe(6)
    expect(positionBetween(undefined, undefined)).toBeGreaterThan(0)
  })
})
