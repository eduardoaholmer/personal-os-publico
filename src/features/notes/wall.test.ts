import { describe, expect, it } from 'vitest'

import { type Task } from '@/features/tasks'

import { readItem } from './as-task'
import { type Note } from './types'
import {
  byRecent,
  type Clock,
  dueLook,
  editedText,
  finds,
  itemsOf,
  looseNotes,
  passes,
  previewOf,
  splitHit,
} from './wall'

const T = '123e4567-e89b-12d3-a456-426614174000'
// Sexta, 25 dez 2026, 12:00 em São Paulo.
const clock: Clock = {
  now: new Date('2026-12-25T15:00:00Z'),
  today: '2026-12-25',
  timeZone: 'America/Sao_Paulo',
}
let serial = 0
const note = (patch: Partial<Note>): Note => ({
  id: `n${(serial += 1)}`,
  user_id: 'u1',
  workspace_id: 'pes',
  folder_id: null,
  title: 'Nota',
  content: '',
  tags: [],
  favorite: false,
  deleted_at: null,
  created_at: '2026-12-20T15:00:00Z',
  updated_at: '2026-12-25T14:00:00Z',
  ...patch,
})
const task = (patch: Partial<Task>) =>
  ({ id: T, title: 'Ligar', due_at: null, has_time: false, completed_at: null, ...patch }) as Task

describe('itens da nota', () => {
  const linked = note({ content: `- [ ] [Ligar](tarefa:${T})\n- [ ] Só aqui\n- [x] Feito\n- [ ] ` })

  it('a marca do item que é tarefa vem da tarefa', () => {
    const done = itemsOf(linked, () => task({ completed_at: '2026-12-25T10:00:00Z' }))
    expect(done.map((i) => [i.text, i.done, i.only])).toEqual([
      ['Ligar', true, false],
      ['Só aqui', false, true],
      ['Feito', true, true],
    ])
  })

  it('tarefa excluída: o item volta a ser só da nota. Sem saber, não conta', () => {
    expect(itemsOf(linked, () => null)[0]).toMatchObject({ done: false, only: true, task: null })
    expect(itemsOf(linked, () => undefined)[0]).toMatchObject({ done: false, only: false })
  })

  it('o número conta só as notas mexidas nos últimos 30 dias', () => {
    const at = (day: string) => note({ content: '- [ ] a\n- [ ] b', updated_at: `${day}T15:00:00Z` })
    const [fresh, edge, old] = [at('2026-12-24'), at('2026-11-25'), at('2026-11-24')]
    const listed = looseNotes([fresh, edge, old, note({ content: '- [x] feito' })], () => null, clock)
    expect(listed.map((l) => l.note.id)).toEqual([fresh.id, edge.id])
    expect(listed[0]?.loose).toHaveLength(2)
  })
})

describe('mural', () => {
  it('ordem, filtros e busca sem acento', () => {
    const a = note({ title: 'Ata', updated_at: '2026-12-24T10:00:00Z', tags: ['reunião'], folder_id: 'f1' })
    const b = note({ title: 'Loja', content: '- Série do **mar**', favorite: true })
    expect([a, b].sort(byRecent).map((n) => n.title)).toEqual(['Loja', 'Ata'])
    expect(passes(a, { kind: 'folder', id: 'f1' })).toBe(true)
    expect(passes(a, { kind: 'favorites' })).toBe(false)
    expect(passes(a, { kind: 'tag', tag: 'reunião' })).toBe(true)
    expect(finds(b, 'serie do mar')).toBe(true)
    expect(finds(a, '#reuniao')).toBe(true)
    expect(finds(a, '#ata')).toBe(false)
  })

  it('o trecho encontrado, no texto com acento', () => {
    expect(splitHit('A Série do mar', 'serie')).toEqual(['A ', 'Série', ' do mar'])
    expect(splitHit('Nada', 'x')).toEqual(['Nada', '', ''])
    const long = note({ content: '- um\n- dois\n- três\n- quatro' })
    expect(previewOf(long, 'tres', 2).map((b) => b.text)).toEqual(['três', 'quatro'])
  })

  it('quando foi mexida', () => {
    const text = (updated_at: string) => editedText({ updated_at }, clock)
    expect(text('2026-12-25T14:59:40Z')).toBe('agora')
    expect(text('2026-12-25T14:48:00Z')).toBe('há 12 min')
    expect(text('2026-12-25T11:50:00Z')).toBe('há 3 h')
    expect(text('2026-12-25T02:00:00Z')).toBe('ontem')
    expect(text('2026-12-21T15:00:00Z')).toBe('segunda')
    expect(text('2026-12-15T15:00:00Z')).toBe('15 dez')
    expect(text('2025-12-15T15:00:00Z')).toBe('15 dez 2025')
  })

  it('o prazo ao lado do item', () => {
    const look = (patch: Partial<Task>) => dueLook(task(patch), clock)
    expect(look({})).toEqual({ text: 'Quando?', tone: 'none' })
    expect(look({ due_at: '2026-12-25T00:00:00Z' })).toEqual({ text: 'hoje', tone: 'today' })
    expect(look({ due_at: '2026-12-28T00:00:00Z' })).toEqual({ text: 'segunda', tone: 'plain' })
    expect(look({ due_at: '2026-12-24T00:00:00Z' })).toEqual({ text: '! ontem', tone: 'late' })
    expect(look({ due_at: '2026-12-26T13:00:00Z', has_time: true })).toEqual({
      text: 'amanhã 10:00',
      tone: 'plain',
    })
    expect(look({ completed_at: '2026-12-25T10:00:00Z' })).toEqual({ text: 'feita', tone: 'done' })
  })
})

describe('data escrita no item', () => {
  const read = (text: string) => readItem(text, clock)

  it('vira o prazo e sai do título, com o "no" e o "até" que vinham antes', () => {
    expect(read('confirmar o texto de contato amanhã')).toMatchObject({
      title: 'Confirmar o texto de contato',
      day: '2026-12-26',
      due_at: '2026-12-26T00:00:00.000Z',
      has_time: false,
    })
    expect(read('Comprar a tinta no sábado')).toMatchObject({ title: 'Comprar a tinta', day: '2026-12-26' })
    expect(read('Mandar as fotos até segunda.')).toMatchObject({
      title: 'Mandar as fotos.',
      day: '2026-12-28',
    })
    expect(read('Pagar para a próxima terça às 10h')).toMatchObject({
      title: 'Pagar',
      day: '2026-12-29',
      due_at: '2026-12-29T13:00:00.000Z',
      has_time: true,
    })
    expect(read('Amanhã ligar para a gráfica !alta')).toMatchObject({
      title: 'Ligar para a gráfica',
      day: '2026-12-26',
      priority: 'high',
    })
  })

  it('"segunda versão" não é um dia, e sem data fica sem prazo', () => {
    expect(read('fechar a segunda versão')).toMatchObject({ title: 'Fechar a segunda versão', day: null })
    expect(read('Pedir a senha do domínio')).toMatchObject({ day: null, due_at: null, priority: 'medium' })
  })

  it('o item é só a data: ela continua sendo o texto', () => {
    expect(read('amanhã')).toMatchObject({ title: 'Amanhã', day: null, due_at: null })
  })
})
