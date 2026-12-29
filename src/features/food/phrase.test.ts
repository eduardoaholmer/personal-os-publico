import { describe, expect, it } from 'vitest'

import { createBook } from './book'
import { amountText, readFoods } from './phrase'
import { type OwnFood } from './types'

const granola: OwnFood = {
  id: '11111111-1111-4111-8111-111111111111',
  user_id: 'u',
  name: 'Granola',
  portion_g: 40,
  kcal: 168,
  protein: 4,
  carbs: 26.4,
  fat: 5.2,
  deleted_at: null,
  created_at: '',
  updated_at: '',
}
const book = createBook([granola])
const read = (text: string) =>
  readFoods(text, book).map((r) => `${r.name} | ${amountText(r) || '-'} | ${r.grams ?? 'sem peso'}`)

describe('readFoods', () => {
  it.each([
    [
      'estrogonofe de frango 250 g, arroz 6 colheres',
      ['Estrogonofe de frango | 250 g | 250', 'Arroz | 6 colheres de sopa | 150'],
    ],
    ['2 ovos e 1 pão francês', ['Ovo | 2 unidades | 90', 'Pão francês | 1 unidade | 50']],
    ['feijão carioca 2 conchas', ['Feijão | 2 conchas | 280']],
    ['200g de peito de frango', ['Frango grelhado | 200 g | 200']],
    ['2 filés de frango', ['Frango grelhado | 2 filés | 200']],
    ['meia maçã', ['Maçã | ½ unidade | 75']],
    ['1 e meia banana', ['Banana | 1,5 unidade | 112.5']],
    ['1,5 kg de batata', ['Batata | 1,5 kg | 1500']],
    ['1 banana pequena', ['Banana | 1 unidade pequena | 56.3']],
    ['arroz 200', ['Arroz | 200 g | 200']],
    ['1 xícara de café', ['Café | 1 xícara de chá | 200']],
    ['2 colheres de sopa de azeite', ['Azeite | 2 colheres de sopa | 16']],
    ['1 porção de granola', ['Granola | 1 porção | 40']],
    ['suco de laranja 1 copo', ['Suco de laranja | 1 copo médio | 240']],
    ['meia dúzia de ovos', ['Ovo | 6 unidades | 270']],
  ])('%s', (text, expected) => {
    expect(read(text)).toEqual(expected)
  })

  it('separa por vírgula, "e", linha e "com", mas não quebra o que a tabela conhece', () => {
    expect(read('arroz, feijão e bife')).toHaveLength(3)
    expect(read('baião de dois')).toEqual(['Baião de dois | - | sem peso'])
    expect(read('tapioca com manteiga')).toEqual(['Tapioca com manteiga | - | sem peso'])
    expect(read('pão com manteiga').map((r) => r.split(' | ')[0])).toEqual(['Pão francês', 'Manteiga'])
    expect(read('frango com molho da casa').map((r) => r.split(' | ')[0])).toEqual([
      'Frango com molho da casa',
    ])
  })

  it('não inventa: sem medida conhecida, fica sem peso; sem certeza, pergunta', () => {
    expect(read('arroz')).toEqual(['Arroz | - | sem peso'])
    expect(read('iogurte natural 1 pote, 2 pacotes de macarrão')).toEqual([
      'Iogurte natural | 1 pote | sem peso',
      'Macarrão | 2 pacotes | sem peso',
    ])
    expect(read('2 conchas de brócolis')).toEqual(['Brócolis | 2 conchas | sem peso'])
    const [cheese] = readFoods('queijo 50 g', book)
    expect(cheese).toMatchObject({ name: 'Queijo', food: null, grams: 50 })
    expect(cheese?.options.length).toBeGreaterThan(3)
    expect(readFoods('panetone 1 fatia', book)[0]).toMatchObject({
      name: 'Panetone',
      food: null,
      grams: null,
    })
  })

  it('ignora o que não é alimento', () => {
    expect(readFoods('  , 200 ; ', book)).toEqual([])
    expect(read('sal a gosto')).toEqual(['Sal | - | sem peso'])
  })
})
