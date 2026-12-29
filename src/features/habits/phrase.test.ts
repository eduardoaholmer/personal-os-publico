import { describe, expect, it } from 'vitest'

import { readPhrase } from './phrase'

const read = (text: string) => {
  const phrase = readPhrase(text)
  return phrase && [phrase.name, phrase.frequency, phrase.remindAt]
}

describe('hábito numa frase', () => {
  it.each([
    ['ler 20 minutos', 'Ler 20 minutos', 'daily', null],
    ['Ler 20 minutos todo dia às 22h', 'Ler 20 minutos', 'daily', '22:00'],
    ['meditar 3 vezes por semana às 7h', 'Meditar', 'week:3', '07:00'],
    ['Correr 2x na semana', 'Correr', 'week:2', null],
    ['nadar três vezes por semana', 'Nadar', 'week:3', null],
    ['ligar para a mãe uma vez por semana', 'Ligar para a mãe', 'week:1', null],
    ['faxina toda semana', 'Faxina', 'week:1', null],
    ['alongar 7x por semana', 'Alongar', 'daily', null],
    ['Meditar seg, qua e sex às 7h', 'Meditar', 'days:135', '07:00'],
    ['praticar inglês às terças e quintas às 19:30', 'Praticar inglês', 'days:24', '19:30'],
    ['terapia toda quinta-feira às 8 da noite', 'Terapia', 'days:4', '20:00'],
    ['caminhar nos dias úteis', 'Caminhar', 'days:12345', null],
    ['correr de segunda a quinta', 'Correr', 'days:1234', null],
    ['cozinhar nos fins de semana', 'Cozinhar', 'days:06', null],
    ['Missa domingo', 'Missa', 'days:0', null],
    ['Faxina sexta', 'Faxina', 'days:5', null],
    ['todo sábado lavar o carro', 'Lavar o carro', 'days:6', null],
    ['tomar remédio à 1h', 'Tomar remédio', 'daily', '01:00'],
  ])('%s', (text, name, frequency, remindAt) => {
    expect(read(text)).toEqual([name, frequency, remindAt])
  })

  it('não confunde quanto dura com a hora do lembrete', () => {
    expect(read('dormir 8h')).toEqual(['Dormir 8h', 'daily', null])
    expect(read('Estudar 1h30 todos os dias')).toEqual(['Estudar 1h30', 'daily', null])
    expect(read('jantar 20h')).toEqual(['Jantar', 'daily', '20:00'])
    expect(read('correr de 5 a 10 km')).toEqual(['Correr de 5 a 10 km', 'daily', null])
    expect(read('dormir às 25h')).toEqual(['Dormir às 25h', 'daily', null])
  })

  it('não confunde outras palavras com dias da semana', () => {
    expect(read('ler a segunda parte do livro')).toEqual(['Ler a segunda parte do livro', 'daily', null])
    expect(read('ter um tempo sem celular')).toEqual(['Ter um tempo sem celular', 'daily', null])
    expect(read('ter aula ter e qui')).toEqual(['Ter aula', 'days:24', null])
    expect(read('Dormir antes da meia-noite')).toEqual(['Dormir antes da meia-noite', 'daily', null])
  })

  it('sem nome ainda não é um hábito; nome comprido cabe no limite', () => {
    expect(readPhrase('  ')).toBeNull()
    expect(readPhrase('todo dia às 7h')).toBeNull()
    expect(readPhrase('a'.repeat(120))?.name).toHaveLength(80)
  })
})
