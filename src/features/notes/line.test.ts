import { Markdown } from '@tiptap/markdown'
import { Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { describe, expect, it } from 'vitest'

import { noteLine, withLine } from './line'

/** Abre no editor e salva de novo, sem mudar nada. */
function throughEditor(content: string) {
  const editor = new Editor({ extensions: [StarterKit, Markdown], content, contentType: 'markdown' })
  const out = { text: editor.getText().trim(), markdown: editor.getMarkdown().trimEnd() }
  editor.destroy()
  return out
}

describe('a primeira linha da nota', () => {
  it('lê o primeiro parágrafo, mesmo partido em duas linhas', () => {
    expect(noteLine('Semana curta.\nValeu a pena.\n\nOutro parágrafo')).toEqual({
      text: 'Semana curta. Valeu a pena.',
      plain: true,
    })
    expect(noteLine('')).toEqual({ text: '', plain: true })
  })

  it('nota que começa por título ou lista ainda não tem linha', () => {
    expect(noteLine('## Decisões\n\nTexto').text).toBe('')
    expect(noteLine('- [ ] Ligar\n').text).toBe('')
  })

  it('com negrito ou link, avisa que não é texto comum', () => {
    expect(noteLine('Fechei o **contrato**')).toEqual({ text: 'Fechei o contrato', plain: false })
    expect(noteLine('Ver [a proposta](https://a.test)').plain).toBe(false)
  })

  it('troca só a primeira linha', () => {
    expect(withLine('', ' Dormi  pouco ')).toBe('Dormi pouco')
    expect(withLine('Antes\n\n- [ ] Ligar', 'Depois')).toBe('Depois\n\n- [ ] Ligar')
    expect(withLine('Antes\n- [ ] Ligar', 'Depois')).toBe('Depois\n\n- [ ] Ligar')
    expect(withLine('## Decisões\n\nTexto', 'Uma linha')).toBe('Uma linha\n\n## Decisões\n\nTexto')
    expect(withLine('Antes\n\n## Decisões', '')).toBe('## Decisões')
    expect(withLine('Antes', '')).toBe('')
  })

  it.each([
    'Fiz 3 * 4 = 12 e a_b_c',
    '--- nem linha',
    '> nem citação <b>',
    'Tom & Jerry &amp; [x] `y` ~z~ \\ fim',
  ])('o que se escreve é o que se lê, também depois do editor: %s', (text) => {
    const markdown = withLine('', text)
    expect(noteLine(markdown)).toEqual({ text, plain: true })
    const saved = throughEditor(markdown)
    expect(saved.text).toBe(text)
    expect(noteLine(saved.markdown)).toEqual({ text, plain: true })
  })

  it.each(['# não é título', '1. também não', '2) idem', '- nem lista', '+ mais'])(
    'o começo da linha não vira título nem lista: %s',
    (text) => {
      const markdown = withLine('', text)
      expect(noteLine(markdown)).toEqual({ text, plain: true })
      expect(throughEditor(markdown).text).toBe(text)
    },
  )
})
