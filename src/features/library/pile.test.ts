import { describe, expect, it } from 'vitest'

import { fitTitle, tonesOf } from './cover'
import {
  mediumIn,
  openedOn,
  pileOf,
  positionAt,
  shelfOf,
  shortcutsOf,
  suggestionFrom,
  suggestionsOf,
} from './pile'
import { type SavedLink } from './types'
import { monthName, spineText } from './words'

const SP = 'America/Sao_Paulo'
const link = (id: string, patch: Partial<SavedLink> = {}): SavedLink => ({
  id,
  user_id: 'u1',
  workspace_id: 'w1',
  kind: 'read',
  url: `https://exemplo.com/${id}`,
  title: id,
  notes: '',
  medium: null,
  takeaway: '',
  read_at: null,
  position: 0,
  deleted_at: null,
  created_at: '2026-12-01T12:00:00Z',
  updated_at: '2026-12-01T12:00:00Z',
  ...patch,
})
const on = (day: number) => `2026-12-${String(day).padStart(2, '0')}T12:00:00Z`
const ids = (list: SavedLink[]) => list.map((l) => l.id)

it('na banca, o mais novo vem primeiro; lido e atalho ficam fora', () => {
  const links = [
    link('meio', { created_at: on(5) }),
    link('novo', { created_at: on(9) }),
    link('velho', { created_at: on(1) }),
    link('lido', { created_at: on(2), read_at: on(3) }),
    link('atalho', { kind: 'shortcut' }),
  ]
  expect(ids(pileOf(links))).toEqual(['novo', 'meio', 'velho'])
})

it('o tipo sai do endereço, e a escolha da pessoa vale mais', () => {
  const video = link('v', { url: 'https://youtu.be/abc' })
  expect(mediumIn(video)).toBe('watch')
  expect(mediumIn({ ...video, medium: 'listen' })).toBe('listen')
  expect(mediumIn(link('a'))).toBe('read')
})

describe('a sugestão do dia', () => {
  const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`
  // n1 é o mais antigo; n8, o mais novo.
  const pile = pileOf(Array.from({ length: 8 }, (_, i) => link(`n${i + 1}`, { created_at: on(i + 1) })))
  const old = ['n1', 'n2', 'n3', 'n4']
  const first = (list: SavedLink[], today: string) => suggestionFrom(suggestionsOf(list, today, SP))?.id ?? ''

  it('num dia vem um antigo, no outro um recente', () => {
    const picks = Array.from({ length: 10 }, (_, i) => first(pile, day(20 + i)))
    const turns = picks.map((id) => old.includes(id))
    expect(turns.slice(1).every((turn, i) => turn !== turns[i])).toBe(true)
    // E não é sempre o mesmo.
    expect(new Set(picks).size).toBeGreaterThan(3)
  })
  it('é a mesma em qualquer aparelho, na ordem que for, e o que chega hoje não a muda', () => {
    const today = day(20)
    expect(first([...pile].reverse().reverse(), today)).toBe(first(pile, today))
    expect(first([link('agora', { created_at: on(20) }), ...pile], today)).toBe(first(pile, today))
    expect(first([link('agora', { created_at: on(20) })], today)).toBe('agora')
    expect(first([], today)).toBe('')
  })
  it('"Sortear outro" passa por todos, alternando, e recomeça', () => {
    const order = suggestionsOf(pile, day(20), SP)
    expect(ids(order).sort()).toEqual(ids(pile).sort())
    const [one, two] = order as [SavedLink, SavedLink]
    expect(old.includes(one.id)).not.toBe(old.includes(two.id))
    expect(suggestionFrom(order, [one.id])).toBe(two)
    expect(suggestionFrom(order, ids(order))).toBe(one)
  })
})

describe('a estante', () => {
  const shelf = shelfOf(
    // 1º de dezembro às 01h UTC ainda é novembro em São Paulo.
    [
      link('dez2', { read_at: on(9) }),
      link('nov', { read_at: '2026-12-01T01:00:00Z', takeaway: 'Uma linha.' }),
      link('dez', { read_at: on(4) }),
      link('velho', { read_at: '2025-03-02T12:00:00Z' }),
      link('na-banca'),
    ],
    SP,
  )
  it('separa os lidos por mês, no fuso da pessoa, sem meses vazios', () => {
    expect(shelf.map((m) => [m.month, ids(m.links)])).toEqual([
      ['2025-03', ['velho']],
      ['2026-11', ['nov']],
      ['2026-12', ['dez', 'dez2']],
    ])
    expect(monthName('2025-03', '2026-12-22')).toBe('março de 2025')
    expect(monthName('2026-11', '2026-12-22')).toBe('novembro')
  })
  it('abre no último com alguma coisa escrita; sem nenhum, no último lido', () => {
    expect(openedOn(shelf)?.id).toBe('nov')
    expect(openedOn(shelf.slice(2))?.id).toBe('dez2')
    expect(openedOn([])).toBeUndefined()
  })
})

describe('a capa', () => {
  it('é sempre a mesma para o mesmo link, na cor do espaço', () => {
    expect(tonesOf('abc', 'violet')).toEqual(tonesOf('abc', 'violet'))
    expect(JSON.stringify(tonesOf('abc', 'violet'))).toContain('--cover-violet-')
    const grounds = new Set(Array.from({ length: 40 }, (_, i) => tonesOf(`id${i}`, 'cyan').ground))
    expect(grounds.size).toBe(4)
  })
  it('o título longo diminui até o limite e corta no fim do espaço dele', () => {
    const short = fitTitle('Ler devagar', 'read', false)
    const long = fitTitle(
      'Uma página com um título bem mais comprido do que cabe na capa '.repeat(4),
      'read',
      false,
    )
    expect(short.size).toBeGreaterThan(long.size)
    expect(long.size).toBeGreaterThanOrEqual(8.5)
    expect(long.lines * long.size * 1.1).toBeLessThanOrEqual(52)
  })
  it('a lombada corta entre palavras', () => {
    expect(spineText('Ler devagar')).toBe('Ler devagar')
    expect(spineText('A história das cores nos mapas do metrô')).toBe('A história das cores nos mapas do…')
  })
})

it('mudar um atalho de lugar não mexe nos outros', () => {
  const keys = [1, 2, 3].map((position) => link(`a${position}`, { kind: 'shortcut', position }))
  const move = (id: string, index: number) => {
    const position = positionAt(keys, id, index)
    return ids(shortcutsOf(keys.map((k) => (k.id === id ? { ...k, position } : k))))
  }
  expect(move('a3', 0)).toEqual(['a3', 'a1', 'a2'])
  expect(move('a1', 1)).toEqual(['a2', 'a1', 'a3'])
  expect(move('a1', 2)).toEqual(['a2', 'a3', 'a1'])
  expect(positionAt([], 'novo', 0)).toBe(-1)
})
