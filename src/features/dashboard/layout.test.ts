import { describe, expect, it } from 'vitest'

import { type Cell, fit } from './fit'
import {
  breakpointFor,
  defaultLayout,
  moveWidget,
  normalizeLayout,
  toggleWidget,
  type WidgetId,
} from './layout'

const ids = (list: Array<{ id: WidgetId }>) => list.map((w) => w.id)

describe('blocos do dashboard', () => {
  it('sem layout salvo usa o padrão', () => {
    expect(normalizeLayout(undefined)).toEqual(defaultLayout())
    expect(ids(normalizeLayout(null))).toEqual([
      'tarefas',
      'olhar',
      'habitos',
      'refeicoes',
      'treino',
      'estudos',
      'projetos',
      'notas',
      'ideias',
      'leituras',
      'atalhos',
    ])
  })

  it('o layout do painel antigo continua valendo: saem os blocos que não existem mais', () => {
    const old = ['aseguir', 'indicadores', 'projetos', 'tarefas', 'agenda', 'notas'].map((id) => ({
      id,
      hidden: id === 'notas',
    }))
    const out = normalizeLayout(old)
    expect(ids(out)).toEqual([
      'projetos',
      'tarefas',
      'olhar',
      'habitos',
      'refeicoes',
      'treino',
      'estudos',
      'notas',
      'ideias',
      'leituras',
      'atalhos',
    ])
    expect(out.find((w) => w.id === 'notas')?.hidden).toBe(true)
  })

  it('descarta desconhecidos e repetidos', () => {
    const out = normalizeLayout([{ id: 'notas', hidden: true }, { id: 'financas' }, { id: 'notas' }, null])
    expect(out.filter((w) => w.id === 'notas')).toEqual([{ id: 'notas', hidden: true }])
    expect(out).toHaveLength(11)
  })

  it('sobe, desce e não passa das pontas', () => {
    const base = defaultLayout()
    expect(ids(moveWidget(base, 'olhar', -1)).slice(0, 2)).toEqual(['olhar', 'tarefas'])
    expect(moveWidget(base, 'tarefas', -1)).toBe(base)
    expect(moveWidget(base, 'atalhos', 1)).toBe(base)
  })

  it('mostrar e esconder', () => {
    expect(toggleWidget(defaultLayout(), 'atalhos').at(-1)).toEqual({ id: 'atalhos', hidden: true })
  })

  it('faixas de tela', () => {
    expect([375, 767, 768, 1279, 1280, 1440].map(breakpointFor)).toEqual([
      'mobile',
      'mobile',
      'tablet',
      'tablet',
      'desktop',
      'desktop',
    ])
  })
})

describe('encaixe', () => {
  const widths = (cells: Cell[]) => cells.map((c) => c.width)

  it('no padrão, Tarefas fica alta ao lado de dois blocos baixos', () => {
    const cells = fit(ids(defaultLayout()), 'desktop')
    expect(cells[0]).toEqual({ width: 7, tall: true })
    expect(widths(cells)).toEqual([7, 5, 5, 4, 4, 4, 7, 5, 6, 6, 12])
  })

  it('toda linha fecha as doze colunas, em qualquer ordem e com qualquer bloco escondido', () => {
    const all = ids(defaultLayout())
    for (const breakpoint of ['desktop', 'tablet'] as const)
      for (let mask = 1; mask < 1 << all.length; mask += 1)
        for (const order of [all, [...all].reverse()]) {
          const shown = order.filter((_, i) => mask & (1 << i))
          const cells = fit(shown, breakpoint)
          expect(cells).toHaveLength(shown.length)
          let row = 0
          let stack = 0
          for (const { width, tall } of cells) {
            // O bloco alto vale por duas linhas: a segunda se fecha com o que vem embaixo do vizinho.
            row += width
            if (tall) stack += width
            if (row === 12) {
              row = stack
              stack = 0
            }
          }
          expect(row).toBe(0)
        }
  })

  it('no celular é uma coluna só', () => {
    expect(fit(['tarefas', 'notas'], 'mobile')).toEqual([
      { width: 12, tall: false },
      { width: 12, tall: false },
    ])
    expect(fit([], 'desktop')).toEqual([])
  })
})
