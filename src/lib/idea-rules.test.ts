import { describe, expect, it } from 'vitest'

import { answersAsText, answersIn, stageOf } from './idea-rules'

const blank = { stage: 'captured', for_whom: '', to_find_out: '', first_step: '' }

describe('a etapa vem das respostas', () => {
  it('nenhuma, uma, duas e as três', () => {
    expect(stageOf(blank)).toBe('captured')
    expect(stageOf({ ...blank, first_step: 'Escrever o convite' })).toBe('evaluating')
    expect(stageOf({ ...blank, first_step: 'Escrever o convite', for_whom: 'Os vizinhos' })).toBe(
      'evaluating',
    )
    expect(stageOf({ ...blank, for_whom: 'a', to_find_out: 'b', first_step: 'c' })).toBe('planned')
  })

  it('só espaços não é resposta', () => {
    expect(answersIn({ ...blank, for_whom: '   ' })).toBe(0)
  })

  it('a que a pessoa já tinha movido não volta para trás', () => {
    expect(stageOf({ ...blank, stage: 'planned' })).toBe('planned')
    expect(stageOf({ ...blank, stage: 'evaluating' })).toBe('evaluating')
    expect(stageOf({ stage: 'evaluating', for_whom: 'a', to_find_out: 'b', first_step: 'c' })).toBe('planned')
  })

  it('um registro guardado antes das perguntas continua valendo', () => {
    expect(stageOf({ stage: 'captured' })).toBe('captured')
    expect(answersAsText({})).toBe('')
  })
})

it('as respostas viram texto na ordem das perguntas', () => {
  expect(answersAsText({ first_step: 'Medir a varanda', for_whom: ' A casa ' })).toBe(
    'Para quem é? A casa\nQual é o primeiro passo? Medir a varanda',
  )
})
