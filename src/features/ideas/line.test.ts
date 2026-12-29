import { describe, expect, it } from 'vitest'

import { newIdeaRow } from './api'
import { filtersOf, inHand, quietDays, stepOf, stuckIdeas } from './line'
import { drawsFrom, seedOf } from '@/lib/draws'
import { type Idea } from './types'
import { listText, projectText } from './words'

const TODAY = '2026-12-26'
const TZ = 'America/Sao_Paulo'
const idea = (id: string, day: string, patch: Partial<Idea> = {}): Idea => ({
  ...newIdeaRow({ id, workspace_id: 'w1', title: `Ideia ${id}` }),
  created_at: `${day}T15:00:00Z`,
  looked_at: `${day}T15:00:00Z`,
  ...patch,
})
const full = { for_whom: 'a', to_find_out: 'b', first_step: 'c' }
const ids = (list: Idea[]) => list.map((i) => i.id)

describe('ideias paradas', () => {
  it('conta os dias desde a última decisão, no fuso da pessoa', () => {
    expect(quietDays(idea('a', '2026-12-26'), TODAY, TZ)).toBe(0)
    // 2h da manhã em UTC ainda é o dia anterior em São Paulo.
    expect(quietDays(idea('a', '2026-12-01', { looked_at: '2026-12-20T02:00:00Z' }), TODAY, TZ)).toBe(7)
  })

  it('entram com 14 dias, da mais antiga para a mais nova, e só enquanto são ideias', () => {
    const list = [
      idea('nova', '2026-12-20'),
      idea('b', '2026-12-12'),
      idea('a', '2026-11-01'),
      idea('olhada', '2026-10-01', { looked_at: '2026-12-25T12:00:00Z' }),
      idea('virou', '2026-10-01', { became_at: '2026-10-05T12:00:00Z' }),
    ]
    expect(ids(stuckIdeas(list, TODAY, TZ))).toEqual(['a', 'b'])
  })
})

describe('a que fica na mão', () => {
  const nova = idea('nova', '2026-12-25', full)
  const meio = idea('meio', '2026-12-20')
  const antiga = idea('antiga', '2026-11-01')
  it('a parada há mais tempo vem primeiro', () => {
    expect(inHand([nova, meio, antiga], [antiga])?.id).toBe('antiga')
  })
  it('sem paradas, a mais nova que ainda tem pergunta', () => {
    expect(inHand([nova, meio], [])?.id).toBe('meio')
    expect(inHand([nova], [])?.id).toBe('nova')
    expect(inHand([], [])).toBeUndefined()
  })
})

it('a foto se revela a cada resposta; a que já estava planejada aparece inteira', () => {
  expect(stepOf(idea('a', TODAY))).toBe(0)
  expect(stepOf(idea('a', TODAY, { first_step: 'c' }))).toBe(1)
  expect(stepOf(idea('a', TODAY, { first_step: 'c', for_whom: 'a' }))).toBe(2)
  expect(stepOf(idea('a', TODAY, full))).toBe(3)
  expect(stepOf(idea('a', TODAY, { stage: 'planned' }))).toBe(3)
  expect(stepOf(idea('a', TODAY, { stage: 'evaluating' }))).toBe(1)
})

it('os filtros contam cada etapa e escondem as vazias, menos a escolhida', () => {
  const list = [idea('a', TODAY), idea('b', '2026-11-01', full), idea('c', TODAY)]
  const read = (chosen: Parameters<typeof filtersOf>[2]) =>
    filtersOf(list, [list[1] as Idea], chosen).map((f) => `${f.label} ${f.ideas.length}`)
  expect(read('all')).toEqual(['Todas 3', 'Capturadas 2', 'Planejadas 1', 'Paradas 1'])
  expect(read('evaluating')).toContain('Em avaliação 0')
})

describe('o que o projeto leva', () => {
  it('só o que existe', () => {
    expect(projectText(idea('a', TODAY))).toBe('As respostas vão junto quando ela virar projeto.')
    expect(projectText(idea('a', TODAY, { first_step: 'c' }))).toBe(
      'O projeto já nasce com a primeira tarefa.',
    )
    expect(projectText(idea('a', TODAY, full))).toBe(
      'O projeto já nasce com a descrição, uma dúvida em Decisões e a primeira tarefa.',
    )
    // As anotações também viram descrição.
    expect(projectText(idea('a', TODAY, { notes: 'x', to_find_out: 'b' }))).toBe(
      'O projeto já nasce com a descrição e uma dúvida em Decisões.',
    )
  })
  it('a lista se lê como uma frase', () => {
    expect(listText(['um'])).toBe('um')
    expect(listText(['um', 'dois', 'três'])).toBe('um, dois e três')
  })
})

it('a foto sai do id: sempre a mesma, e diferente de uma ideia para outra', () => {
  const first = (id: string) => {
    const draw = drawsFrom(seedOf(id))
    return [draw(), draw(), draw()]
  }
  expect(first('a')).toEqual(first('a'))
  expect(first('a')).not.toEqual(first('b'))
  expect(first('a').every((n) => n >= 0 && n < 1)).toBe(true)
})
