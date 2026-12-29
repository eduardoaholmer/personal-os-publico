import { describe, expect, it } from 'vitest'

import { freeName, MAX_EXERCISES, readLine, readLines } from './lines'

const short = (text: string) => {
  const line = readLine(text)
  return line && [line.name, line.sets, line.reps, line.kg, line.rest]
}

describe('uma linha vira um exercício', () => {
  it.each([
    ['supino reto 4x8 60kg', ['Supino reto', 4, 8, 60, 90]],
    ['Remada baixa 3 x 10 com 47,5 kg 60s', ['Remada baixa', 3, 10, 47.5, 60]],
    ['1. Flexão 3x15', ['Flexão', 3, 15, 0, 90]],
    ['2) Rosca direta 3x10', ['Rosca direta', 3, 10, 0, 90]],
    ['- Leg press 45: 4x12 – 120 kg', ['Leg press 45', 4, 12, 120, 90]],
    ['Leg press 45° - 4x12 - 120 kg', ['Leg press 45°', 4, 12, 120, 90]],
    ['Prancha', ['Prancha', 3, 10, 0, 90]],
    ['Prancha 3x40s', ['Prancha', 3, 40, 0, 90]],
    ['Agachamento 4×8 70 quilos descanso 120 s', ['Agachamento', 4, 8, 70, 120]],
    ['4x8 Agachamento 70kg', ['Agachamento', 4, 8, 70, 90]],
    ['Desenvolvimento com halteres 3x10 14kg', ['Desenvolvimento com halteres', 3, 10, 14, 90]],
    ['Levantamento de peso 5x5 com 80kg com descanso de 180s', ['Levantamento de peso', 5, 5, 80, 180]],
    ['Stiff 3 séries de 12 repetições, 40kg', ['Stiff', 3, 12, 40, 90]],
    ['Puxada 3x8-12 45kg', ['Puxada', 3, 12, 45, 90]],
    ['Puxada 3x8 a 12', ['Puxada', 3, 12, 0, 90]],
    ['Agachamento 5x5 100kg 2 min', ['Agachamento', 5, 5, 100, 120]],
    ['Agachamento 5x5 pausa de 2min30', ['Agachamento', 5, 5, 0, 150]],
    ['Rosca 3x10 - 60s', ['Rosca', 3, 10, 0, 60]],
    ['Rosca 3x10-12kg', ['Rosca', 3, 10, 12, 90]],
    ['Rosca 3x10 12kg por lado, 45s', ['Rosca por lado', 3, 10, 12, 45]],
    ['Supino-reto 4x8', ['Supino-reto', 4, 8, 0, 90]],
    ['Crucifixo 3x12 s/ carga', ['Crucifixo s/ carga', 3, 12, 0, 90]],
  ])('%s', (text, expected) => expect(short(text)).toEqual(expected))

  it('sem nome ainda não é um exercício', () => {
    expect(['', '   ', '4x8', '- ', '60kg', '1.'].map(readLine)).toEqual([null, null, null, null, null, null])
  })

  it('respeita os limites da ficha', () => {
    expect(short('Supino 99x999 5000kg 9999s')).toEqual(['Supino', 20, 200, 1000, 900])
    expect(short('Supino 0x0 0kg 0s')).toEqual(['Supino', 1, 1, 0, 0])
    expect(readLine('a'.repeat(300))?.name).toHaveLength(120)
  })
})

it('uma ficha colada ignora as linhas em branco e para no limite', () => {
  expect(readLines('Supino 4x8\n\n  \r\nRemada 3x10\r\n').map((e) => e.name)).toEqual(['Supino', 'Remada'])
  expect(readLines(Array(60).fill('Supino').join('\n'))).toHaveLength(MAX_EXERCISES)
})

it('o nome sugerido é a primeira letra livre', () => {
  expect(freeName([])).toBe('Treino A')
  expect(freeName(['Treino A', ' treino b ', 'Pernas'])).toBe('Treino C')
  expect(freeName(['Treino B'])).toBe('Treino A')
})
