import { describe, expect, it } from 'vitest'

import { boxOf, hourRange, layoutDay, monthGrid, monthLabel, monthStart, weekDays } from './week'

describe('semana e mês', () => {
  it('a semana começa no dia escolhido no perfil', () => {
    // 19 dez 2026 é sábado.
    expect(weekDays('2026-12-19', 1)).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ])
    expect(weekDays('2026-12-19', 0)[0]).toBe('2026-12-13')
  })

  it('o mês cabe sempre em 6 semanas', () => {
    const grid = monthGrid('2026-12-19', 1)
    expect(grid).toHaveLength(6)
    expect(grid[0]?.[0]).toBe('2026-11-30')
    expect(grid[5]?.[6]).toBe('2027-01-10')
    expect(monthStart('2026-12-19', 1)).toBe('2027-01-01')
    expect(monthStart('2026-01-15', -1)).toBe('2025-12-01')
    expect(monthLabel('2026-12-19')).toBe('Dezembro de 2026')
  })
})

describe('grade de horas', () => {
  it('vai das 7h às 23h e se estende para caber os itens', () => {
    expect(hourRange([])).toEqual({ from: 7, to: 23 })
    expect(hourRange([{ start: 6 * 60 + 30, end: 7 * 60 }])).toEqual({ from: 6, to: 23 })
    expect(hourRange([{ start: 22 * 60, end: 23 * 60 + 30 }])).toEqual({ from: 7, to: 24 })
  })

  it('converte minutos em posição, com altura mínima para o título', () => {
    expect(boxOf({ start: 9 * 60, end: 10 * 60 }, 7)).toEqual({ top: 96, height: 48 })
    expect(boxOf({ start: 9 * 60, end: 9 * 60 + 5 }, 7).height).toBe(22)
  })

  it('itens sobrepostos dividem a largura; o seguinte volta a ocupar tudo', () => {
    const placed = layoutDay([
      { id: 'a', start: 540, end: 600 },
      { id: 'b', start: 570, end: 630 },
      { id: 'c', start: 660, end: 720 },
    ])
    const byId = Object.fromEntries(placed.map((p) => [p.item.id, { column: p.column, columns: p.columns }]))
    expect(byId).toEqual({
      a: { column: 0, columns: 2 },
      b: { column: 1, columns: 2 },
      c: { column: 0, columns: 1 },
    })
  })
  it('numa coluna estreita empilha quem não começa junto', () => {
    const placed = layoutDay([
      { id: 'a', start: 540, end: 660 },
      { id: 'b', start: 600, end: 690 },
    ])
    expect(placed.map((p) => [p.item.id, p.stacked, p.coveredFrom])).toEqual([
      ['a', true, 600],
      ['b', true, undefined],
    ])
    const together = layoutDay([
      { id: 'a', start: 540, end: 660 },
      { id: 'b', start: 540, end: 600 },
    ])
    expect(together.map((p) => p.stacked)).toEqual([false, false])
  })
})
