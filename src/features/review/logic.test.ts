import { describe, expect, it } from 'vitest'

import { type DayItems, type TimedItem } from '@/features/calendar'
import { type Milestone, type Project } from '@/features/projects'
import { type Task } from '@/features/tasks'

import {
  bestDay,
  bestWords,
  byDay,
  chosenWeek,
  comingOf,
  inLine,
  isWeekNote,
  latePending,
  meetingsOf,
  noteTitle,
  pendingOf,
  pendingTask,
  plannedWeek,
  suggestedWeek,
  weekFrom,
  weekLabel,
} from './logic'
import { ageText, dueText, openingOf } from './words'

const TZ = 'America/Sao_Paulo'
/** Quinta, 24 dez 2026, 12h em São Paulo. */
const NOW = new Date('2026-12-24T15:00:00Z')
const TODAY = '2026-12-24'
const names = {
  projects: new Map([['p1', { id: 'p1', name: 'Site', workspace_id: 'w2' } as Project]]),
  spaces: new Map([
    ['w1', 'Pessoal'],
    ['w2', 'Trabalho'],
  ]),
}
const task = (id: string, patch: Partial<Task> = {}) =>
  ({
    id,
    title: id,
    workspace_id: 'w1',
    project_id: null,
    parent_id: null,
    deleted_at: null,
    completed_at: null,
    status: 'todo',
    due_at: null,
    has_time: false,
    created_at: '2026-12-01T12:00:00Z',
    ...patch,
  }) as Task

describe('as duas semanas', () => {
  it('nos dois primeiros dias sugere fechar a anterior; depois, a atual', () => {
    expect(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-27'].map((d) => suggestedWeek(d, 1))).toEqual([
      '2026-12-14',
      '2026-12-14',
      '2026-12-21',
      '2026-12-21',
    ])
    // Semana que começa no domingo.
    expect(suggestedWeek('2026-12-20', 0)).toBe('2026-12-13')
    expect(suggestedWeek('2026-12-22', 0)).toBe('2026-12-20')
  })

  it('o endereço aceita um dia ou uma palavra, só dentro das semanas que dá para ver', () => {
    const chosen = (asked: string | null) => chosenWeek(asked, TODAY, 1)
    expect(chosen(null)).toBe('2026-12-21')
    expect(chosen('esta')).toBe('2026-12-21')
    expect(chosen('passada')).toBe('2026-12-14')
    expect(chosen('2026-12-10')).toBe('2026-12-07')
    expect(chosen('2027-03-01')).toBe('2026-12-21')
    expect(chosen('2020-01-01')).toBe('2026-11-09')
    expect(chosen('2026-02-31')).toBe('2026-12-21')
    expect(chosen('qualquer')).toBe('2026-12-21')
  })

  it('a que recebe vem depois da revisada e nunca é uma que já acabou', () => {
    expect(plannedWeek('2026-12-21', TODAY, 1)).toBe('2026-12-28')
    expect(plannedWeek('2026-11-09', TODAY, 1)).toBe('2026-12-28')
    // Na segunda, revisando a anterior, recebe a que está começando.
    expect(plannedWeek('2026-12-14', '2026-12-21', 1)).toBe('2026-12-21')
    expect(plannedWeek('2026-12-21', '2026-12-21', 1)).toBe('2026-12-28')
  })

  it('o nome trata a virada de mês e a anotação leva o ano', () => {
    expect(weekLabel('2026-12-21')).toBe('21 a 27 dez')
    expect(weekLabel('2026-12-28')).toBe('28 dez a 3 jan')
    expect(noteTitle('2026-12-28')).toBe('Revisão da semana: 28 dez a 3 jan 2027')
    expect(isWeekNote(noteTitle('2026-12-28'))).toBe(true)
    expect(isWeekNote('Ideias')).toBe(false)
  })
})

describe('o que falta decidir', () => {
  const milestone = (id: string, patch: Partial<Milestone> = {}) =>
    ({
      id,
      name: id,
      project_id: 'p1',
      due_on: '2026-12-20',
      completed_at: null,
      deleted_at: null,
      ...patch,
    }) as Milestone

  it('tarefas e marcos que venceram, do mais antigo ao mais novo', () => {
    const late = latePending(
      [
        task('ontem', { due_at: '2026-12-23T00:00:00Z' }),
        task('de manhã', { due_at: '2026-12-24T12:00:00Z', has_time: true }),
        task('à tarde', { due_at: '2026-12-24T18:00:00Z', has_time: true }),
        task('hoje', { due_at: '2026-12-24T00:00:00Z' }),
        task('feita', {
          due_at: '2026-12-22T00:00:00Z',
          completed_at: '2026-12-22T12:00:00Z',
          status: 'done',
        }),
        task('subtarefa', { due_at: '2026-12-22T00:00:00Z', parent_id: 'x' }),
        task('sem data'),
      ],
      [
        milestone('atrasado'),
        milestone('mesmo dia', { due_on: '2026-12-23' }),
        milestone('de hoje', { due_on: TODAY }),
        milestone('concluído', { completed_at: '2026-12-20T12:00:00Z' }),
        milestone('sem projeto à vista', { project_id: 'p9' }),
      ],
      names,
      NOW,
      TZ,
    )
    expect(late.map((item) => item.title)).toEqual(['atrasado', 'ontem', 'mesmo dia', 'de manhã'])
    expect(late[0]).toMatchObject({ place: 'Marco · Site', workspaceId: 'w2', due: '2026-12-20' })
    expect(late.map((item) => dueText(item, TODAY, TZ))).toEqual([
      'domingo, 20',
      'ontem',
      'ontem',
      'hoje, 9:00',
    ])
  })

  it('o que foi puxado vem primeiro e o que foi pulado vai para o fim, na ordem dos pulos', () => {
    const items = ['a', 'b', 'c', 'd'].map((id) => pendingTask(task(id), names, TZ))
    const order = (front: string | null, skipped: string[]) =>
      inLine(items, front, skipped)
        .map((item) => item.title)
        .join('')
    expect(order(null, [])).toBe('abcd')
    expect(order(null, ['task:b', 'task:a'])).toBe('cdba')
    expect(order('task:c', ['task:c'])).toBe('cabd')
  })

  it('a idade de quem espera uma data', () => {
    expect([TODAY, '2026-12-23', '2026-12-01'].map((day) => ageText(day, TODAY))).toEqual([
      'criada hoje',
      'criada ontem',
      'criada há 23 dias',
    ])
  })
})

describe('o dia sugerido', () => {
  const week = (loads: number[], first = '2026-12-28') =>
    weekFrom(first).map((day, i) => ({ day, load: loads[i] ?? 0 }))
  const best = (loads: number[], item = task('x')) =>
    bestDay(week(loads), pendingTask(item, names, TZ), NOW, TZ)

  it('é o dia útil com menos coisa, e o primeiro no empate', () => {
    expect(best([2, 1, 0, 1, 1, 0, 0])).toBe('2026-12-30')
    expect(best([1, 1, 1, 1, 1, 0, 0])).toBe('2026-12-28')
  })

  it('não oferece dia que passou, nem hoje para uma hora que já foi', () => {
    const now = (loads: number[], item: Task) =>
      bestDay(week(loads, '2026-12-21'), pendingTask(item, names, TZ), NOW, TZ)
    expect(now([0, 0, 0, 0, 3], task('x'))).toBe(TODAY)
    const morning = task('x', { due_at: '2026-12-23T12:00:00Z', has_time: true })
    expect(now([0, 0, 0, 0, 3], morning)).toBe('2026-12-25')
    // Sobrou só o fim de semana.
    expect(bestDay(week([], '2026-12-21').slice(5), undefined, NOW, TZ)).toBe('2026-12-26')
    expect(bestDay(week([], '2026-12-21').slice(0, 3), undefined, NOW, TZ)).toBeNull()
  })

  it('só diz "a mais leve" quando é', () => {
    const say = (loads: number[]) => bestWords(week(loads), '2026-12-28', TODAY).note
    expect(say([0, 1, 1, 1, 1, 0, 0])).toBe('livre')
    expect(say([1, 1, 2, 1, 1, 1, 1])).toBe('a mais leve')
    expect(say([1, 1, 2, 1, 1, 0, 1])).toBe('dia útil mais leve')
  })
})

describe('os dias', () => {
  const at = (hour: number) => Date.UTC(2026, 11, 24, hour)
  const timed = (key: string, kind: string, end: number, done = false) =>
    ({ key, title: key, kind, done, startsAt: at(end - 1), endsAt: at(end) }) as TimedItem
  const chip = (key: string, kind: string) =>
    ({ key, title: key, kind, done: false }) as DayItems['chips'][number]
  const today: DayItems = {
    day: TODAY,
    timed: [
      timed('a', 'event', 10),
      timed('b', 'google', 20),
      timed('feita', 'task', 9, true),
      timed('passou', 'task', 12.5),
      timed('vem', 'task', 21),
    ],
    chips: [chip('prazo', 'task'), chip('viagem', 'event'), chip('marco', 'milestone')],
  }

  it('compromisso conta depois de terminar; feito ou passado sai do que vem', () => {
    expect(meetingsOf(today, TODAY, at(12)).map((m) => m.key)).toEqual(['a'])
    expect(meetingsOf({ ...today, day: '2026-12-23' }, TODAY, at(12)).map((m) => m.key)).toEqual([
      'viagem',
      'a',
    ])
    expect(pendingOf(today, at(12)).timed.map((i) => i.key)).toEqual(['b', 'vem'])
  })

  it('o que vem segue a ordem do dia', () => {
    const list = comingOf(pendingOf(today, at(12)), TZ)
    expect(list.map((item) => [item.title, item.time, item.event])).toEqual([
      ['viagem', null, true],
      ['b', '16:00', true],
      ['vem', '17:00', false],
      ['prazo', null, false],
      ['marco', null, false],
    ])
    expect(openingOf(list)).toEqual({ time: '16:00', title: 'b' })
    expect(openingOf(list.slice(3))).toEqual({ time: null, title: 'prazo' })
    expect(openingOf([])).toBeNull()
  })

  it('a conclusão vale no dia do fuso do perfil', () => {
    const days = byDay(['2026-12-28T02:00:00Z', '2026-12-28T12:00:00Z', null], (row) => row, TZ)
    expect([...days.keys()]).toEqual(['2026-12-27', '2026-12-28'])
  })
})
