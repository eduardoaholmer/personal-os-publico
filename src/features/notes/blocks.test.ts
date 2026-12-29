import { describe, expect, it } from 'vitest'

import {
  inline,
  linkItem,
  marksOf,
  mirrorTasks,
  plainText,
  readBlocks,
  readSheet,
  unlinkTask,
} from './blocks'

const T = '123e4567-e89b-12d3-a456-426614174000'
const U = '323e4567-e89b-12d3-a456-426614174000'
const P = '223e4567-e89b-12d3-a456-426614174000'

describe('ler a nota em pedaços', () => {
  it('título, texto, lista, itens, citação e código', () => {
    const md = [
      '## Decisões',
      '',
      'Ela gostou do **caminho novo** e quer',
      'o site no ar.',
      '',
      '- Cores frias',
      '1. Primeiro',
      '- [x] Fechar as cores',
      '- [ ] Pedir a senha',
      '  - [ ] com o subitem',
      '',
      '> Todo quadro',
      '> começa com bagunça.',
      '',
      '```js',
      'const a = 1',
      '- [ ] isto é código',
      '```',
      '',
      '---',
    ].join('\n')
    expect(readBlocks(md).map(({ kind, text, line }) => [kind, text, line])).toEqual([
      ['heading', 'Decisões', 0],
      ['text', 'Ela gostou do caminho novo e quer o site no ar.', 2],
      ['bullet', 'Cores frias', 5],
      ['bullet', 'Primeiro', 6],
      ['item', 'Fechar as cores', 7],
      ['item', 'Pedir a senha', 8],
      ['item', 'com o subitem', 9],
      ['quote', 'Todo quadro começa com bagunça.', 11],
      ['code', 'const a = 1\n- [ ] isto é código', 14],
    ])
    expect(readBlocks(md).filter((b) => b.kind === 'item' && b.done)).toHaveLength(1)
  })

  it('o item é a tarefa quando o link dela vem antes de qualquer texto solto', () => {
    const owner = (raw: string) => readBlocks(`- [ ] ${raw}`)[0]?.taskId ?? null
    expect(owner(`[Ligar](tarefa:${T})`)).toBe(T)
    expect(owner(`**[Ligar](tarefa:${T})** amanhã`)).toBe(T)
    expect(owner(`[Site](projeto:${P}) [Ligar](tarefa:${T})`)).toBe(T)
    expect(owner(`Depois de [Ligar](tarefa:${T}), mandar o e-mail`)).toBeNull()
    expect(owner('Ligar')).toBeNull()
  })

  it('mostra o texto como se lê, com os escapes desfeitos', () => {
    expect(inline(String.raw`2 \* 3, snake\_case e \[urgente\]`)).toBe('2 * 3, snake_case e [urgente]')
    expect(inline('A &lt; B &amp; C')).toBe('A < B & C')
    expect(inline('_itálico_, ~~riscado~~ e `código`')).toBe('itálico, riscado e código')
    expect(inline(String.raw`[\[urgente\] ligar](tarefa:${T}) já`)).toBe('[urgente] ligar já')
  })

  it('texto corrido para prévia e busca, sem o código', () => {
    expect(plainText(`## Objetivo\n\n- [x] Mapear **o** [processo](tarefa:${T})\n> citação`)).toBe(
      'Objetivo Mapear o processo citação',
    )
  })
})

describe('item que vira tarefa', () => {
  const first = (md: string) => readBlocks(md)[0]

  it('o texto do item vira o link, e o resto da nota não muda', () => {
    const md = 'Antes\n\n- [ ] Pedir a senha\n- [ ] Outro'
    const linked = linkItem(md, 2, T)
    expect(linked).toBe(`Antes\n\n- [ ] [Pedir a senha](tarefa:${T})\n- [ ] Outro`)
    expect(unlinkTask(linked, T)).toBe(md)
  })

  it('preserva o link que já estava no meio ou no começo do item', () => {
    expect(linkItem(`- [ ] Mandar o orçamento do [Site](projeto:${P}) hoje`, 0, T)).toBe(
      `- [ ] [Mandar o orçamento do](tarefa:${T}) [Site](projeto:${P}) hoje`,
    )
    const after = linkItem(`- [ ] [Site](projeto:${P}) mandar o orçamento`, 0, T)
    expect(after).toBe(`- [ ] [Site](projeto:${P}) [mandar o orçamento](tarefa:${T})`)
    expect(first(after)?.taskId).toBe(T)
  })

  it('não deixa marca de negrito aberta nem colchete solto', () => {
    const bold = linkItem(`- [ ] **Mandar o [Site](projeto:${P}) hoje**`, 0, T)
    expect(first(bold)).toMatchObject({ taskId: T, text: 'Mandar o Site hoje' })
    expect(bold).not.toContain('*')
    const bracket = linkItem('- [ ] nota [urgente', 0, T)
    expect(first(bracket)).toMatchObject({ taskId: T, text: 'nota [urgente' })
  })

  it('a marca acompanha a tarefa; sem resposta, fica a do texto', () => {
    const md = `- [ ] [Um](tarefa:${T})\n- [x] [Dois](tarefa:${U})\n- [x] Só da nota`
    expect(mirrorTasks(md, (id) => id === T)).toBe(
      `- [x] [Um](tarefa:${T})\n- [ ] [Dois](tarefa:${U})\n- [x] Só da nota`,
    )
    expect(mirrorTasks(md, () => undefined)).toBe(md)
    expect([...marksOf(md)]).toEqual([
      [T, false],
      [U, true],
    ])
  })
})

describe('folha em branco', () => {
  it('a primeira linha é o título, cada linha seguinte é um parágrafo', () => {
    expect(readSheet('\n  Ata da reunião \nPresentes: eu\nFalta a data\n')).toEqual({
      title: 'Ata da reunião',
      content: 'Presentes: eu\n\nFalta a data',
    })
    expect(readSheet('  \n ')).toEqual({ title: '', content: '' })
  })

  it('itens, listas e código continuam juntos', () => {
    const { title, content } = readSheet(
      '# Casa\n[ ] tinta\n[x] rolo\n- pincel\ntexto\n```\na\n\nb\n```\nfim',
    )
    expect(title).toBe('Casa')
    expect(content).toBe('- [ ] tinta\n- [x] rolo\n- pincel\n\ntexto\n\n```\na\n\nb\n```\n\nfim')
  })

  it('começou por um item: não há título, e nada se perde', () => {
    expect(readSheet('[ ] pedir a senha\n[ ] mandar as fotos')).toEqual({
      title: '',
      content: '- [ ] pedir a senha\n- [ ] mandar as fotos',
    })
  })

  it('primeira linha longa demais: o que não coube continua no texto', () => {
    const long = `${'palavra '.repeat(45)}fim`
    const { title, content } = readSheet(long)
    expect(title.length).toBeLessThanOrEqual(300)
    expect(`${title} ${content}`).toBe(long)
  })
})
