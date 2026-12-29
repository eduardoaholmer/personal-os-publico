import { describe as group, expect, it } from 'vitest'

import { type PendingChange } from '@/lib/sync/outbox'

import { describe, endsText } from './describe'
import { withPending } from './pending'
import { crumple, placeBalls, rampX, rampY, sceneOf } from './ramp'
import { type TrashItem, type TrashKind, type TrashRow } from './types'

const clock = { today: '2026-12-22', timeZone: 'America/Sao_Paulo' }
const NOW = Date.parse('2026-12-22T12:00:00Z')
const days = (n: number) => new Date(NOW + n * 86_400_000).toISOString()

const row = (
  kind: TrashKind,
  item: Record<string, unknown> = {},
  extra: TrashRow['extra'] = {},
  left = 20,
): TrashRow => ({
  kind,
  id: 'x',
  workspace_id: 'w1',
  deleted_at: days(left - 30),
  expires_at: days(left),
  item,
  extra,
})
const read = (...args: Parameters<typeof row>): TrashItem => describe(row(...args), NOW, clock)

group('o que cada item diz', () => {
  it('a tarefa conta de onde saiu e o que volta com ela', () => {
    expect(read('tasks', { title: 'Ligar', notes: 'Cedo' }, { project: 'Reforma', count: 3 })).toMatchObject({
      title: 'Ligar',
      type: 'Tarefa',
      snippet: 'Cedo',
      place: 'Reforma',
      returns: ['Volta para Reforma', 'Voltam junto 3 subtarefas'],
      left: 20,
    })
    expect(read('tasks', { title: 'Parte' }, { parent: 'Mudança', project: 'Reforma' }).returns).toEqual([
      'Volta para a tarefa Mudança',
    ])
    expect(read('tasks', { title: 'Só', due_at: '2027-01-05T15:00:00Z' }, { count: 1 })).toMatchObject({
      snippet: 'Prazo em 5 de janeiro de 2027.',
      returns: ['Volta junto 1 subtarefa'],
      place: 'Tarefas',
    })
  })

  it('a nota sem título usa o começo do texto e não o repete', () => {
    expect(read('notes', { title: '', content: '# Compras\n- pão' })).toMatchObject({ snippet: '' })
    expect(read('notes', { title: '', content: '# Compras' }).title).toBe('Compras')
    expect(read('notes', { title: 'Lista', content: '**pão** e leite' }).snippet).toBe('pão e leite')
  })

  it('eventos, contas e lançamentos mostram dia e valor', () => {
    expect(
      read('events', {
        title: 'Reunião',
        starts_at: '2026-12-05T21:00:00Z',
        ends_at: '2026-12-05T22:00:00Z',
      }),
    ).toMatchObject({ gone: 'Excluído', snippet: 'Sábado, 5 de dezembro, das 18:00 às 19:00.' })
    expect(
      read('events', { title: 'Folga', all_day: true, starts_on: '2026-12-24', ends_on: '2026-12-26' })
        .snippet,
    ).toBe('De 24 de dezembro a 26 de dezembro.')
    expect(
      read('finance_bills', { name: 'Jornal', amount_cents: 3990, every_months: 1, starts_on: '2026-10-28' })
        .snippet,
    ).toMatch(/^R\$\s39,90, todo mês, no dia 28\.$/)
    expect(
      read('finance_entries', { amount_cents: 4500, day: '2026-12-20' }, { category: 'Lazer' }),
    ).toMatchObject({ title: 'Lazer', module: 'finance' })
    expect(read('finance_accounts', { name: 'Azul', kind: 'card' })).toMatchObject({
      type: 'Cartão',
      gone: 'Excluído',
      stays: 'Os lançamentos ficam.',
    })
  })

  it('avisa quando o espaço também foi excluído e nunca fica sem nome', () => {
    expect(read('ideas', { title: ' ' }, { space_gone: true })).toMatchObject({
      title: 'Ideia sem nome',
      returns: ['O espaço dele também volta'],
    })
  })

  it('conta os dias pelo calendário da pessoa', () => {
    expect([20, 1, 0.2].map((left) => read('ideas', {}, {}, left).left)).toEqual([20, 1, 0])
    expect(read('ideas', {}, {}, 30).age).toBe(0)
    expect(read('ideas', {}, {}, 0).age).toBe(1)
    expect([0, 1, 12].map(endsText)).toEqual(['some hoje', 'some amanhã', 'some em 12 dias'])
  })
})

group('rampa', () => {
  const items = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `k${i}`, age: i / n }))
  const apart = (balls: { x: number; y: number; r: number }[]) =>
    balls.every((a, i) => balls.slice(i + 1).every((b) => Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r - 3))

  it.each([
    ['celular', 343, false],
    ['tablet', 728, false],
    ['computador', 964, true],
    ['tela larga', 1124, true],
  ])('no %s ninguém fica em cima de ninguém nem fora da cena', (_, width, beside) => {
    const scene = sceneOf(width, beside)
    for (const n of [1, 5, 15, 60]) {
      const { balls, hidden } = placeBalls(scene, items(n))
      expect(balls.length + hidden).toBe(n)
      expect(apart(balls)).toBe(true)
      for (const { x, y, r } of balls) {
        expect(x - r).toBeGreaterThanOrEqual(0)
        expect(x + r).toBeLessThanOrEqual(width)
        expect(y - r).toBeGreaterThanOrEqual(96)
        // A folha aberta ocupa o canto direito.
        if (beside && x + r > width - 374) expect(y - r).toBeGreaterThanOrEqual(290)
      }
    }
  })

  it('quando não cabem todos, ficam os que somem antes', () => {
    const { balls, hidden } = placeBalls(sceneOf(964, true), items(80))
    expect(hidden).toBeGreaterThan(0)
    expect(balls.map((ball) => ball.key)).toContain('k79')
  })

  it('a rampa só desce, e cada bolinha fica perto do dia dela', () => {
    const scene = sceneOf(964, true)
    if (scene.kind !== 'ramp') throw new Error('esperava a rampa')
    const ys = [0, 0.25, 0.5, 0.75, 1].map((age) => rampY(scene, age))
    expect(ys).toEqual([...ys].sort((a, b) => a - b))
    const [ball] = placeBalls(scene, [{ key: 'a', age: 0.5 }]).balls
    expect(ball?.x).toBeCloseTo(rampX(scene, 0.5), 0)
  })

  it('o mesmo papel tem sempre as mesmas dobras', () => {
    expect(crumple('tasks:1')).toEqual(crumple('tasks:1'))
    expect(crumple('tasks:1')).not.toEqual(crumple('tasks:2'))
  })
})

group('o que ainda não subiu', () => {
  const change = (patch: Partial<PendingChange>): PendingChange => ({
    table: 'tasks',
    id: 'a',
    kind: 'update',
    payload: { deleted_at: days(0) },
    row: { id: 'a', title: 'Nova', deleted_at: days(0), workspace_id: 'w1' },
    ...patch,
  })
  const saved = (id: string, kind: TrashKind = 'tasks') => ({ ...row(kind), id })
  const ids = (rows: TrashRow[]) => rows.map((item) => item.id)

  it('entra o que acabou de ser excluído neste aparelho, com 30 dias', () => {
    const [own] = withPending([], [change({})], false)
    expect(own).toMatchObject({ kind: 'tasks', id: 'a', workspace_id: 'w1', expires_at: days(30) })
    expect(ids(withPending([saved('a')], [change({})], false))).toEqual(['a'])
  })

  it('sai o que foi restaurado ou excluído de vez', () => {
    const back = change({ payload: { deleted_at: null }, row: { id: 'a', deleted_at: null } })
    expect(ids(withPending([saved('a'), saved('b')], [back], false))).toEqual(['b'])
    const drop = change({
      table: 'trash_delete',
      kind: 'rpc',
      payload: { p_items: [{ kind: 'tasks', id: 'b' }] },
      row: null,
    })
    expect(ids(withPending([saved('a'), saved('b')], [drop], false))).toEqual(['a'])
  })

  it('Finanças ficam no lado delas; nota em branco e subtarefa não entram', () => {
    const bill = change({ table: 'finance_bills', id: 'f' })
    expect(ids(withPending([], [bill], false))).toEqual([])
    expect(ids(withPending([], [bill], true))).toEqual(['f'])
    const blank = change({ table: 'notes', row: { id: 'a', title: '', content: ' ', deleted_at: days(0) } })
    expect(withPending([], [blank], false)).toEqual([])
    const part = change({ id: 'p', row: { id: 'p', title: 'Parte', parent_id: 'a', deleted_at: days(0) } })
    expect(ids(withPending([], [change({}), part], false))).toEqual(['a'])
    // Só o histórico interno mudou: não é da lixeira.
    expect(withPending([], [change({ table: 'food_entries' })], false)).toEqual([])
  })
})
