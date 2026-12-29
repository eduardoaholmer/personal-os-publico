import { describe, expect, it } from 'vitest'

import { spanText } from '@/lib/duration'

import {
  type Focus,
  focusOf,
  hourMarks,
  hourText,
  kickerOf,
  labelsOf,
  markOf,
  MAX_LANES,
  momentOf,
  placeOf,
  POINT_MINUTES,
  rulerStart,
  ticksOf,
  type Timing,
} from './day'

const at = (text: string) => Number(text.split(':')[0]) * 60 + Number(text.split(':')[1])
const event = (title: string, start: string, end: string, patch: Partial<Timing> = {}): Timing => ({
  key: title,
  title,
  kind: 'event',
  start: at(start),
  end: at(end),
  done: false,
  ...patch,
})
/** O texto do que está em foco às tantas horas. */
const kickerAt = (items: Timing[], time: string) => kickerOf(focusOf(items, at(time)) as Focus<Timing>)
const point = (kind: 'task' | 'meal', title: string, start: string, done = false): Timing => ({
  key: title,
  title,
  kind,
  start: at(start),
  end: at(start) + POINT_MINUTES,
  done,
})

describe('o agora', () => {
  const day = [
    event('Reunião', '9:00', '10:00'),
    point('meal', 'Almoço', '12:30'),
    point('task', 'Enviar a proposta', '14:00'),
    event('Aula', '19:00', '20:00'),
  ]

  it('dentro de um compromisso conta quanto falta para acabar', () => {
    const focus = focusOf(day, at('9:20'))
    expect(focus).toMatchObject({ item: { title: 'Reunião' }, state: 'now', minutes: 40 })
    expect(kickerOf(focus as Focus<Timing>)).toBe('Agora. Faltam 40 min para acabar')
    expect(kickerAt(day, '9:59')).toBe('Agora. Falta 1 min para acabar')
  })

  it('no intervalo conta quanto falta para a próxima coisa', () => {
    const focus = focusOf(day, at('18:18'))
    expect(focus).toMatchObject({ item: { title: 'Aula' }, state: 'ahead', minutes: 42 })
    expect(kickerOf(focus as Focus<Timing>)).toBe('A seguir, em 42 min')
    expect(kickerAt(day, '10:00')).toBe('A seguir, em 2h30')
  })

  it('tarefa e refeição chegam na hora, sem contagem para acabar', () => {
    const focus = focusOf(day, at('12:40'))
    expect(focus).toMatchObject({ item: { title: 'Almoço' }, state: 'due', minutes: 0 })
    expect(kickerOf(focus as Focus<Timing>)).toBe('Chegou a hora, 12:30')
  })

  it('o que já foi feito não conta, e no fim do dia não sobra nada', () => {
    expect(focusOf([point('task', 'Ligar', '14:00', true)], at('13:00'))).toBeNull()
    expect(focusOf(day, at('21:00'))).toBeNull()
  })

  it('evento muito longo é pano de fundo: o que há dentro dele vem antes', () => {
    const work = event('Trabalho', '9:00', '18:00')
    expect(focusOf([work, event('Reunião', '14:00', '15:00')], at('13:30'))?.item.title).toBe('Reunião')
    expect(focusOf([work, event('Reunião', '14:00', '15:00')], at('14:10'))?.item.title).toBe('Reunião')
    const late = focusOf([work, event('Jantar', '20:00', '21:00')], at('16:00'))
    expect(late).toMatchObject({ item: { title: 'Trabalho' }, state: 'now', minutes: 120 })
  })

  it('evento que passa da meia-noite conta até o fim de verdade', () => {
    const party = { ...event('Festa', '22:00', '23:00'), end: at('26:00') }
    expect(focusOf([party], at('23:30'))).toMatchObject({ state: 'now', minutes: 150 })
    expect(hourText(party.end)).toBe('2:00')
  })

  it('a tarefa cuja hora passou fica marcada; o evento só passou', () => {
    const task = point('task', 'Ligar', '14:00')
    expect(momentOf(task, at('15:00'))).toBe('late')
    expect(markOf(task, at('15:00'))).toBe('!')
    expect(markOf({ ...task, done: true }, at('13:00'))).toBe('✓')
    expect(momentOf(event('Reunião', '14:00', '14:30'), at('15:00'))).toBe('past')
  })

  it('durações por extenso', () => {
    expect([5, 60, 125, 600].map(spanText)).toEqual(['5 min', '1h', '2h05', '10h'])
  })
})

describe('a régua', () => {
  it('começa às 6h, ou antes se o dia começou antes', () => {
    expect(rulerStart([], at('10:00'))).toBe(360)
    expect(rulerStart([event('Voo', '4:30', '7:00')], at('10:00'))).toBe(240)
    expect(rulerStart([], at('0:20'))).toBe(0)
    expect(placeOf(at('15:00'), 360)).toBe(0.5)
  })

  it('um traço a cada quinze minutos, com o que passou e o que está ocupado', () => {
    const ticks = ticksOf([event('Aula', '19:00', '20:00')], at('12:00'), 360)
    expect(ticks).toHaveLength(73)
    expect(ticks.filter((t) => t.hour)).toHaveLength(19)
    expect(ticks.filter((t) => t.past)).toHaveLength(25)
    expect(ticks.filter((t) => t.busy)).toHaveLength(4)
    // O que foi feito antes da hora deixa de ocupar o que ainda vem.
    expect(ticksOf([point('task', 'Ligar', '19:00', true)], at('12:00'), 360).some((t) => t.busy)).toBe(false)
  })

  it('as horas escritas dão lugar à hora de agora', () => {
    expect(hourMarks(at('15:00'), 360, 1000)).toEqual([6, 8, 10, 12, 14, 16, 18, 20, 22, 24])
    expect(hourMarks(at('14:10'), 360, 1000)).not.toContain(14)
    expect(hourMarks(at('12:00'), 360, 320)).toEqual([6, 10, 14, 18, 24])
    expect(hourMarks(at('23:50'), 360, 1000).at(-1)).toBe(22)
  })

  it('as etiquetas não se encostam', () => {
    const day = [
      event('Reunião da semana', '9:00', '10:00'),
      point('task', 'Enviar a proposta', '9:30'),
      event('Dentista', '10:00', '11:00'),
      event('Uma aula com o nome bem comprido no fim do dia', '23:00', '23:50'),
    ]
    const view = labelsOf(day, at('8:00'), 360, 1000)
    const labels = view?.labels ?? []
    expect(labels).toHaveLength(4)
    expect(view?.count).toBeGreaterThan(1)
    for (const a of labels)
      for (const b of labels)
        if (a !== b && a.lane === b.lane)
          expect(a.left + a.width <= b.left || b.left + b.width <= a.left).toBe(true)
    expect(Math.max(...labels.map((l) => l.left + l.width))).toBeLessThanOrEqual(1000)
  })

  it('dia cheio: o que passou encolhe e, se não couber, vira lista', () => {
    const crowd = (count: number, first: string, gap: number) =>
      Array.from({ length: count }, (_, i) => {
        const start = at(first) + i * gap
        return { ...event(`Compromisso número ${i} do dia`, first, first), start, end: start + 5 }
      })
    const view = labelsOf(crowd(4, '9:00', 30), at('18:00'), 360, 1000)
    expect(view?.labels.every((l) => l.short)).toBe(true)
    expect(view?.count).toBeLessThanOrEqual(MAX_LANES)
    // Ainda por vir, precisa do nome: quatro linhas não cabem.
    expect(labelsOf(crowd(4, '19:00', 30), at('18:00'), 360, 1000)).toBeNull()
    expect(labelsOf(crowd(1, '9:00', 0), at('18:00'), 360, 360)).toBeNull()
  })
})
