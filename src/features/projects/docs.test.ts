import { describe, expect, it } from 'vitest'

import { type Note } from '@/features/notes'

import { notesAbout, starterNote, withoutProject } from './docs'

const id = 'a0000000-0000-4000-8000-000000000001'
const site = { id, name: 'Site [novo]' }
const note = (content: string, patch: Partial<Note> = {}) =>
  ({
    id: content.slice(0, 8),
    title: '',
    content,
    updated_at: '2026-12-10',
    deleted_at: null,
    ...patch,
  }) as Note

describe('as notas de um projeto', () => {
  it('o marcador da tela não é texto; a citação no meio da frase é', () => {
    const [first, second] = notesAbout(
      [
        note(`Conversa sobre o [Site](projeto:${id}) de hoje.`, { updated_at: '2026-12-12' }),
        note(`${starterNote(site)}Ela quer calma.`),
        note('Nada a ver.'),
        note(`[Site](projeto:${id})`, { deleted_at: '2026-12-11' }),
      ],
      site,
    )
    expect(first?.excerpt).toBe('Ela quer calma.')
    expect(second?.excerpt).toBe('Conversa sobre o Site de hoje.')
  })

  it('tirar do projeto tira o marcador inteiro e só solta a citação', () => {
    expect(withoutProject(`${starterNote(site)}Ela quer calma.`, site)).toBe('Ela quer calma.')
    expect(withoutProject(`Sobre o [Site](projeto:${id}) de hoje.`, site)).toBe('Sobre o Site de hoje.')
    // Com texto na mesma linha, o link faz parte da frase.
    expect(withoutProject(`[Site](projeto:${id}) vai ao ar.`, site)).toBe('Site vai ao ar.')
  })
})
