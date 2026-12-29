import { describe, expect, it } from 'vitest'

import { lessonsText, parseLessons, reconcile } from './parse'
import { type Lesson } from './types'

/** "Módulo: aula, aula" por módulo, para ler o resultado de relance. */
function shape(text: string) {
  const out: string[] = []
  let module: string | null = null
  for (const lesson of parseLessons(text)) {
    if (lesson.module !== module) out.push(`${lesson.module || '-'}: ${lesson.title}`)
    else out[out.length - 1] += `, ${lesson.title}`
    module = lesson.module
  }
  return out
}

describe('lista de aulas colada', () => {
  it('uma por linha, sem módulos', () => {
    expect(shape('O laço while\nO laço for\n\n\nParar e pular\n')).toEqual([
      '-: O laço while, O laço for, Parar e pular',
    ])
  })

  it('títulos com # viram módulos, e só eles', () => {
    expect(shape('# Repetição\nO laço while\nExemplos:\n# Listas\nO que é uma lista')).toEqual([
      'Repetição: O laço while, Exemplos:',
      'Listas: O que é uma lista',
    ])
  })

  it('dois pontos e "Módulo 2" também', () => {
    expect(shape('Começo:\nInstalar\nMódulo 2 - Listas\nCriar\nPercorrer')).toEqual([
      'Começo: Instalar',
      'Módulo 2 - Listas: Criar, Percorrer',
    ])
  })

  it('aulas recuadas ou numeradas dentro do título', () => {
    expect(shape('Repetição\n  O laço while\n  O laço for\nListas\n\tCriar')).toEqual([
      'Repetição: O laço while, O laço for',
      'Listas: Criar',
    ])
    expect(shape('1. Repetição\n1.1 O laço while\n1.2 O laço for\n2. Listas\n2.1 Criar')).toEqual([
      'Repetição: O laço while, O laço for',
      'Listas: Criar',
    ])
  })

  it('grupos separados por linha em branco começam pelo título', () => {
    expect(shape('Repetição\nO laço while\nO laço for\n\nListas\nCriar\nPercorrer')).toEqual([
      'Repetição: O laço while, O laço for',
      'Listas: Criar, Percorrer',
    ])
    expect(shape('Repetição\n\nO laço while\nO laço for\n\nListas\n\nCriar\nPercorrer')).toEqual([
      'Repetição: O laço while, O laço for',
      'Listas: Criar, Percorrer',
    ])
  })

  it('tira marcadores, numeração e duração', () => {
    expect(
      shape('- 1. Boas-vindas (02:10)\n* 02 - Variáveis • 12 min\n[x] 3) Tipos    1:02:33\n12:40\n8 min\n'),
    ).toEqual(['-: Boas-vindas, Variáveis, Tipos'])
  })

  it('não estraga nomes que têm número', () => {
    expect(shape('3 formas de estudar\nAula 1 - Introdução\nA reunião das 10:30\nPython 3.12')).toEqual([
      '-: 3 formas de estudar, Aula 1 - Introdução, A reunião das 10:30, Python 3.12',
    ])
  })

  it('livro só com capítulos: cada um é uma aula', () => {
    expect(shape('Capítulo 1\nCapítulo 2\nCapítulo 3')).toEqual(['-: Capítulo 1, Capítulo 2, Capítulo 3'])
  })

  it('corta no limite do banco', () => {
    expect(parseLessons(Array.from({ length: 600 }, (_, i) => `Assunto ${i}`).join('\n'))).toHaveLength(500)
    expect(parseLessons('a'.repeat(300))[0]?.title).toHaveLength(200)
  })
})

const lesson = (id: string, module: string, title: string, done = false): Lesson => ({
  id,
  module,
  title,
  done_at: done ? '2026-12-20T10:00:00.000Z' : null,
})

describe('editar a lista', () => {
  const before = [
    lesson('a', 'Repetição', 'O laço while', true),
    lesson('b', 'Repetição', 'O laço for', true),
    lesson('c', 'Listas', 'Criar'),
  ]

  it('vai e volta igual', () => {
    expect(lessonsText(before)).toBe('# Repetição\nO laço while\nO laço for\n\n# Listas\nCriar')
    expect(reconcile(before, parseLessons(lessonsText(before)))).toEqual(before)
    const flat = [lesson('a', '', 'Capítulo 1', true), lesson('b', '', 'Capítulo 2')]
    expect(reconcile(flat, parseLessons(lessonsText(flat)))).toEqual(flat)
  })

  it('acrescenta sem perder o que foi feito', () => {
    const after = reconcile(
      before,
      parseLessons('# Repetição\nO laço while\nPausa\nO laço for\n# Listas\nCriar'),
    )
    expect(after.map((l) => [l.title, Boolean(l.done_at)])).toEqual([
      ['O laço while', true],
      ['Pausa', false],
      ['O laço for', true],
      ['Criar', false],
    ])
    expect(after[0]?.id).toBe('a')
  })

  it('mudar o nome da aula ou do módulo guarda o feito', () => {
    const renamed = reconcile(before, parseLessons('# Repetição\nLaço while\nO laço for\n# Listas\nCriar'))
    expect(renamed[0]).toMatchObject({ id: 'a', title: 'Laço while', done_at: before[0]?.done_at })
    const moved = reconcile(before, parseLessons('# Laços\nO laço while\nO laço for\n# Listas\nCriar'))
    expect(moved.map((l) => l.id)).toEqual(['a', 'b', 'c'])
  })

  it('tirar uma aula não passa o feito para outra', () => {
    const after = reconcile(before, parseLessons('# Repetição\nO laço for\n# Listas\nCriar\nPercorrer'))
    expect(after.map((l) => [l.title, Boolean(l.done_at)])).toEqual([
      ['O laço for', true],
      ['Criar', false],
      ['Percorrer', false],
    ])
    // Sai a primeira e entra outra no fim: não é a mesma com nome novo.
    const swapped = reconcile(before, parseLessons('# Repetição\nO laço for\nExercícios\n# Listas\nCriar'))
    expect(swapped.map((l) => [l.title, Boolean(l.done_at)])).toEqual([
      ['O laço for', true],
      ['Exercícios', false],
      ['Criar', false],
    ])
  })
})
