import { describe, expect, it } from 'vitest'

import { mergeFields } from './merge'

describe('mesclagem por campo', () => {
  it('campos diferentes se juntam', () => {
    const base = { title: 'A' }
    const server = { title: 'A', priority: 'high' }
    expect(mergeFields({ title: 'B' }, base, server)).toEqual({ apply: { title: 'B' }, conflicts: [] })
  })

  it('o mesmo campo com valores diferentes pede escolha', () => {
    expect(mergeFields({ due_at: '2026-12-20' }, { due_at: null }, { due_at: '2026-12-25' })).toEqual({
      apply: {},
      conflicts: [{ field: 'due_at', mine: '2026-12-20', theirs: '2026-12-25' }],
    })
  })

  it('"a última vez que…" fica com a mais recente, sem perguntar', () => {
    const base = { looked_at: '2026-12-01T10:00:00Z' }
    const mine = { looked_at: '2026-12-20T10:00:00.000Z' }
    expect(mergeFields(mine, base, { looked_at: '2026-12-10T10:00:00+00:00' })).toEqual({
      apply: mine,
      conflicts: [],
    })
    expect(mergeFields(mine, base, { looked_at: '2026-12-28T10:00:00+00:00' })).toEqual({
      apply: {},
      conflicts: [],
    })
    // "Desfazer" volta a data de propósito: ninguém mais mexeu, vale o meu.
    expect(mergeFields(base, mine, mine).apply).toEqual(base)
  })

  it('lido nos dois aparelhos não vira pergunta; lido num e devolvido no outro, sim', () => {
    const read = (at: string | null) => ({ read_at: at })
    const [early, late] = [read('2026-12-20T10:00:00.000Z'), read('2026-12-21T10:00:00.000Z')]
    expect(mergeFields(early, read(null), late)).toEqual({ apply: {}, conflicts: [] })
    expect(mergeFields(late, read(null), early)).toEqual({ apply: late, conflicts: [] })
    expect(mergeFields(read(null), early, late).conflicts).toHaveLength(1)
  })

  it('os dois chegaram ao mesmo valor: nada a fazer', () => {
    expect(mergeFields({ status: 'done' }, { status: 'todo' }, { status: 'done' })).toEqual({
      apply: {},
      conflicts: [],
    })
  })

  it('o mesmo instante, escrito pelo app e devolvido pelo Postgres, não é conflito', () => {
    const mine = { completed_at: '2026-12-28T02:58:12.300Z' }
    expect(
      mergeFields(mine, { completed_at: null }, { completed_at: '2026-12-28T02:58:12.3+00:00' }),
    ).toEqual({ apply: {}, conflicts: [] })
    // Ninguém mexeu desde a base: vale o meu.
    const due = { due_at: '2026-12-29T12:00:00.000Z' }
    expect(mergeFields({ due_at: null }, due, { due_at: '2026-12-29T12:00:00+00:00' })).toEqual({
      apply: { due_at: null },
      conflicts: [],
    })
    // Um segundo depois já é outro.
    expect(
      mergeFields(mine, { completed_at: null }, { completed_at: '2026-12-28T02:58:13.3+00:00' }).conflicts,
    ).toHaveLength(1)
  })

  it('compara listas pelo conteúdo', () => {
    expect(mergeFields({ tags: ['a', 'b'] }, { tags: ['a'] }, { tags: ['a'] }).apply).toEqual({
      tags: ['a', 'b'],
    })
    expect(mergeFields({ tags: ['a', 'b'] }, { tags: ['a'] }, { tags: ['a', 'c'] }).conflicts).toHaveLength(1)
  })
})

describe('dias fora da série', () => {
  it('somam o que cada aparelho pôs ou tirou, sem conflito', () => {
    const merge = (mine: string[], base: string[], theirs: string[]) =>
      mergeFields({ recurrence_skip: mine }, { recurrence_skip: base }, { recurrence_skip: theirs })
    expect(merge(['18'], [], ['11'])).toEqual({ apply: { recurrence_skip: ['11', '18'] }, conflicts: [] })
    // "Desfazer" tira só o meu.
    expect(merge(['04'], ['04', '18'], ['04', '11', '18'])).toEqual({
      apply: { recurrence_skip: ['04', '11'] },
      conflicts: [],
    })
    expect(merge(['11'], [], ['11', '18'])).toEqual({ apply: {}, conflicts: [] })
  })
})

describe('listas de itens (séries e exercícios)', () => {
  const set = (n: number, reps = 10) => ({ exercise: 'e1', n, reps })
  const merge = (mine: unknown, base: unknown, theirs: unknown) =>
    mergeFields({ entries: mine }, { entries: base }, { entries: theirs })

  it('séries feitas em dois aparelhos se somam', () => {
    expect(merge([set(1), set(2)], [set(1)], [set(1), set(3)])).toEqual({
      apply: { entries: [set(1), set(2), set(3)] },
      conflicts: [],
    })
  })

  it('apagar vale dos dois lados; na mesma série, fica a minha', () => {
    expect(merge([set(1)], [set(1), set(2)], [set(1), set(2), set(3)]).apply).toEqual({
      entries: [set(1), set(3)],
    })
    expect(merge([set(1), set(2)], [set(1), set(2)], [set(2)])).toEqual({ apply: {}, conflicts: [] })
    expect(merge([set(1, 8)], [set(1)], [set(1, 12)]).apply).toEqual({ entries: [set(1, 8)] })
  })

  it('a ordem das chaves do jsonb não conta como mudança', () => {
    const plan = [{ id: 'e1', name: 'Remada' }]
    expect(mergeFields({ plan: [] }, { plan }, { plan: [{ name: 'Remada', id: 'e1' }] })).toEqual({
      apply: { plan: [] },
      conflicts: [],
    })
  })

  it('aulas marcadas em dois aparelhos valem as duas', () => {
    const l = (id: string, done_at: string | null = null) => ({ id, title: id, done_at })
    const base = [l('a'), l('b'), l('c')]
    expect(
      mergeFields(
        { lessons: [l('a', 'hoje'), l('b'), l('c')] },
        { lessons: base },
        { lessons: [l('a'), l('b', 'ontem'), l('c'), l('d')] },
      ),
    ).toEqual({ apply: { lessons: [l('a', 'hoje'), l('b', 'ontem'), l('c'), l('d')] }, conflicts: [] })
  })

  it('links guardados em dois aparelhos ficam os dois', () => {
    const l = (url: string) => ({ label: url, url })
    expect(
      mergeFields({ links: [l('a'), l('b')] }, { links: [l('a')] }, { links: [l('a'), l('c')] }),
    ).toEqual({ apply: { links: [l('a'), l('b'), l('c')] }, conflicts: [] })
  })
})
