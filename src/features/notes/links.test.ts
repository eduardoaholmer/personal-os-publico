import { beforeEach, describe, expect, it } from 'vitest'

import { clearDraft, draftToRestore, readDraft, writeDraft } from './drafts'
import { extractLinks, linkHref, parseHref, routeOf } from './links'

const T = '123e4567-e89b-12d3-a456-426614174000'
const P = '223e4567-e89b-12d3-a456-426614174000'

describe('vínculos no Markdown', () => {
  it('extrai tarefa, projeto e nota sem repetir', () => {
    const md = `- [ ] Revisar a [proposta](tarefa:${T})\n\nVer [Personal OS](projeto:${P}) e [de novo](tarefa:${T}). [site](https://exemplo.test)`
    expect(extractLinks(md)).toEqual([
      { type: 'task', id: T },
      { type: 'project', id: P },
    ])
  })

  it('href ↔ vínculo e rota', () => {
    expect(linkHref('note', T)).toBe(`nota:${T}`)
    expect(parseHref(`projeto:${P}`)).toEqual({ type: 'project', id: P })
    expect(parseHref('https://exemplo.test')).toBeNull()
    expect(routeOf({ type: 'task', id: T })).toBe(`/tarefas?tarefa=${T}`)
    expect(routeOf({ type: 'note', id: T })).toBe(`/anotacoes/${T}`)
    expect(parseHref(`curso:${P}`)).toEqual({ type: 'course', id: P })
    expect(routeOf({ type: 'course', id: P })).toBe(`/estudos?curso=${P}`)
  })
})

describe('rascunho no aparelho', () => {
  beforeEach(() => localStorage.clear())

  it('grava, lê e só apaga se for o conteúdo salvo', () => {
    writeDraft('n1', { title: 'Ata', content: 'um' })
    expect(readDraft('n1')).toMatchObject({ title: 'Ata', content: 'um' })
    clearDraft('n1', { title: 'Ata', content: 'outro' })
    expect(readDraft('n1')).not.toBeNull()
    clearDraft('n1', { title: 'Ata', content: 'um' })
    expect(readDraft('n1')).toBeNull()
  })

  it('restaura só o rascunho mais novo que o servidor', () => {
    writeDraft('n1', { title: 'Ata', content: 'digitado' }, new Date('2026-12-19T18:00:05Z'))
    const server = { title: 'Ata', content: 'antigo', updated_at: '2026-12-19T18:00:00Z' }
    expect(draftToRestore('n1', server)?.content).toBe('digitado')
    expect(draftToRestore('n1', { ...server, updated_at: '2026-12-19T18:10:00Z' })).toBeNull()
    expect(draftToRestore('n1', { ...server, content: 'digitado' })).toBeNull()
    expect(readDraft('n1')).toBeNull()
  })
})
