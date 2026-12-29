import { describe, expect, it } from 'vitest'

import { type Task } from '@/features/tasks'

import {
  type Decision,
  decidedOnes,
  decisionDay,
  decisionsIn,
  limitText,
  openOnes,
  whenText,
  withOption,
} from './decisions'
import { sizeText } from '@/lib/size'

import { extensionOf, MAX_FILE, opensInTab, QUOTA, safeName, sortUploads } from './files'
import { type Clock, viewProject } from './overview'
import { legsOf, paceOf, paceText, suggestedDay, verdictOf } from './pace'
import { halfAt, marksOf, onRoad, placeForks, roadDay, roadOf, roadShape, rungsOf, weekMarks } from './road'
import { type Milestone, type Project } from './types'

// Quarta, 23 dez 2026, 15:00 em São Paulo.
const clock: Clock = {
  now: new Date('2026-12-23T18:00:00Z'),
  today: '2026-12-23',
  timeZone: 'America/Sao_Paulo',
}
const noon = (key: string) => `${key}T15:00:00.000Z`

let seq = 0
const task = (patch: Partial<Task> = {}) => {
  seq += 1
  return {
    id: `t${seq}`,
    project_id: 'p1',
    milestone_id: null,
    parent_id: null,
    title: `Tarefa ${seq}`,
    status: 'todo',
    due_at: null,
    has_time: false,
    position: seq,
    completed_at: null,
    deleted_at: null,
    created_at: noon('2026-12-11'),
    ...patch,
  } as Task
}
const done = (day: string, patch: Partial<Task> = {}) => task({ completed_at: noon(day), ...patch })
const milestone = (id: string, due_on: string | null, patch: Partial<Milestone> = {}) =>
  ({
    id,
    project_id: 'p1',
    name: `Marco ${id}`,
    due_on,
    completed_at: null,
    deleted_at: null,
    position: 0,
    created_at: noon('2026-12-11'),
    ...patch,
  }) as Milestone
const view = (ms: Milestone[], ts: Task[]) =>
  viewProject(
    { id: 'p1', status: 'active', created_at: noon('2026-12-01'), position: 1 } as Project,
    ms,
    ts,
    clock,
  )
const said = (text: ReturnType<typeof verdictOf>) =>
  [text.before, text.said, text.after].filter(Boolean).join(' ')

describe('o ritmo do projeto', () => {
  it('só fala depois de três concluídas', () => {
    const two = paceOf([done('2026-12-20'), done('2026-12-21')], clock)
    expect(two.perDay).toBe(0)
    expect(paceText(two)).toBe('Conclua mais uma tarefa para eu comparar com as datas.')
    expect(paceText(paceOf([], clock))).toBe('Conclua três tarefas para eu comparar com as datas.')
    const [leg] = legsOf(view([milestone('a', '2026-12-30')], [task({ milestone_id: 'a' })]), two, clock)
    expect(leg).toMatchObject({ needs: null, over: 0 })
    expect(said(verdictOf(leg as never))).toBe('1 tarefa para 7 dias.')
  })

  it('conta desde o começo do projeto, no mínimo uma semana e no máximo quatro', () => {
    const four = ['12', '15', '18', '22'].map((d) => done(`2026-12-${d}`))
    expect(paceOf(four, clock)).toMatchObject({ done: 4, days: 12, perDay: 4 / 12 })
    expect(paceText(paceOf(four, clock))).toBe('Uma tarefa a cada 3 dias, nas últimas 2 semanas.')
    const old = [...four, done('2026-11-10', { created_at: noon('2026-11-01') })]
    // A de novembro alonga a janela, mas ficou fora dela.
    expect(paceOf(old, clock)).toMatchObject({ done: 4, days: 28 })
    const fresh = [1, 2, 3].map(() => done('2026-12-22', { created_at: noon('2026-12-22') }))
    expect(paceOf(fresh, clock).days).toBe(7)
    expect(paceText(paceOf(fresh, clock))).toBe('Uma tarefa a cada 2 dias, na última semana.')
    const fast = Array.from({ length: 21 }, () => done('2026-12-22', { created_at: noon('2026-12-22') }))
    expect(paceText(paceOf(fast, clock))).toBe('3 tarefas por dia, na última semana.')
  })

  it('separa por semana, da mais antiga para esta', () => {
    const days = ['2026-12-23', '2026-12-17', '2026-12-16', '2026-11-26', '2026-11-25']
    expect(
      paceOf(
        days.map((d) => done(d, { created_at: noon('2026-11-20') })),
        clock,
      ).weeks,
    ).toEqual([1, 0, 1, 2])
  })
})

describe('os marcos contra o ritmo', () => {
  // Quatro em doze dias: uma a cada três.
  const past = ['12', '15', '18', '22'].map((d) => done(`2026-12-${d}`))
  const legs = (ms: Milestone[], ts: Task[]) => {
    const all = [...past, ...ts]
    return legsOf(view(ms, all), paceOf(all, clock), clock)
  }

  it('o que vence antes também precisa ser feito antes', () => {
    const [a, b] = legs(
      [milestone('a', '2026-12-30'), milestone('b', '2027-01-03')],
      [
        task({ milestone_id: 'a' }),
        task({ milestone_id: 'a' }),
        task({ milestone_id: 'b' }),
        task({ milestone_id: 'b' }),
      ],
    )
    expect(said(verdictOf(a as never))).toBe('2 tarefas para 7 dias. ✓ Cabe, e sobra 1 dia.')
    expect(suggestedDay(a as never)).toBeNull()
    expect(b).toMatchObject({ before: 2, needs: 12, room: 11, over: 1, ready: '2027-01-04' })
    expect(said(verdictOf(b as never))).toBe(
      '2 tarefas para 11 dias. ! No seu ritmo, passa 1 dia, contando o que vem antes.',
    )
    expect(suggestedDay(b as never)).toBe('2027-01-04')
  })

  it('atrasado, sem data, sem tarefa e tudo feito dizem coisas diferentes', () => {
    const [late, empty, ready, undated] = legs(
      [
        milestone('late', '2026-12-20'),
        milestone('empty', '2026-12-28'),
        milestone('ready', '2026-12-29'),
        milestone('undated', null),
      ],
      [
        task({ milestone_id: 'late' }),
        done('2026-12-22', { milestone_id: 'ready' }),
        task({ milestone_id: 'undated' }),
      ],
    )
    expect(said(verdictOf(late as never))).toBe('! 3 dias de atraso. Falta 1 tarefa.')
    expect(suggestedDay(late as never)).toBe('2026-12-26')
    expect(said(verdictOf(empty as never))).toBe('Nenhuma tarefa ligada a ele.')
    expect(said(verdictOf(ready as never))).toBe('✓ Tudo feito. Já dá para concluir o marco.')
    expect(said(verdictOf(undated as never))).toBe('1 tarefa, sem data.')
    expect(suggestedDay(undated as never)).toBe('2026-12-28')
  })

  it('no dia da data, não diz "para 0 dias"', () => {
    const [today] = legsOf(
      view([milestone('a', clock.today)], [task({ milestone_id: 'a' })]),
      paceOf([], clock),
      clock,
    )
    expect(said(verdictOf(today as never))).toBe('1 tarefa para hoje.')
  })
})

describe('a estrada', () => {
  const v = view(
    [milestone('feito', '2026-12-14', { completed_at: noon('2026-12-14') }), milestone('a', '2027-01-01')],
    [done('2026-12-12'), task({ due_at: '2027-01-08T00:00:00.000Z' })],
  )

  it('vai do primeiro passo ao último dia marcado, com folga', () => {
    const road = roadOf(v, [], clock)
    expect(road).toEqual({ from: '2026-12-10', to: '2027-01-10', days: 31 })
    expect(roadOf(v, ['2027-01-20', null], clock).to).toBe('2027-01-22')
    expect(roadOf(view([], []), [], clock)).toMatchObject({ from: '2026-12-14', to: '2027-01-04' })
  })

  it('uma data muito longe não espreme o resto', () => {
    const far = view([milestone('a', '2029-01-01')], [done('2025-01-01'), done('2026-12-12')])
    expect(roadOf(far, [], clock)).toMatchObject({ from: '2026-12-10', to: '2027-01-04' })
  })

  it('é mais larga onde há mais tarefas e nunca passa do teto', () => {
    expect(halfAt([], 5)).toBe(10)
    expect(halfAt([5, 5], 5)).toBeGreaterThan(halfAt([5], 5))
    expect(halfAt([5], 5)).toBeGreaterThan(halfAt([5], 8))
    expect(
      halfAt(
        Array.from({ length: 80 }, () => 5),
        5,
      ),
    ).toBeLessThanOrEqual(62)
    expect(roadShape([2], 10, 100)).toMatch(/^M0\.0 .*L1000\.0 .*Z$/)
  })

  it('empilha as tarefas do mesmo dia dentro dela', () => {
    const road = roadOf(v, [], clock)
    const same = Array.from({ length: 10 }, () => done('2026-12-15'))
    const marks = marksOf([...same, task()], road, clock)
    expect(marks).toHaveLength(10)
    expect(Math.max(...marks.map((m) => Math.abs(m.y) + m.height / 2))).toBeLessThan(62)
    expect(marks[0]?.left).toBeCloseTo(onRoad(road, '2026-12-15'))
  })

  it('arrastar para entre hoje e o fim dela', () => {
    const road = roadOf(v, [], clock)
    expect(roadDay(road, '2027-01-01', 100, 310, clock.today)).toBe('2027-01-10')
    expect(roadDay(road, '2027-01-01', 30, 310, clock.today)).toBe('2027-01-04')
    expect(roadDay(road, '2027-01-01', -200, 310, clock.today)).toBe(clock.today)
  })

  it('as datas embaixo não se encostam nem ficam em cima de hoje', () => {
    const road = roadOf(v, [], clock)
    expect(weekMarks(road, clock.today, 1000).map((m) => m.day)).toEqual([
      '2026-12-14',
      '2026-12-21',
      '2026-12-28',
      '2027-01-04',
    ])
    // Mais estreita, 21 dez ficaria em cima de "hoje", 23.
    const tight = weekMarks(road, clock.today, 300).map((m) => (m.left / 100) * 300)
    expect(weekMarks(road, clock.today, 600).map((m) => m.day)).not.toContain('2026-12-21')
    tight.slice(1).forEach((x, i) => expect(x - (tight[i] as number)).toBeGreaterThanOrEqual(58))
  })
})

describe('as decisões na estrada', () => {
  const spans = (forks: ReturnType<typeof placeForks>) =>
    forks.map((f) => ({ ...f, a: f.toLeft ? f.x - f.width : f.x, b: f.toLeft ? f.x : f.x + f.width }))

  it('a linha de uma nunca passa pelo nome da outra', () => {
    const items = [120, 160, 300, 330, 520, 700, 705, 980].map((x, i) => ({ id: `${i}`, x, width: 200 }))
    const forks = spans(placeForks(items, 1000))
    expect(forks.length).toBeGreaterThanOrEqual(6)
    for (const one of forks)
      for (const other of forks) {
        if (one.id === other.id) continue
        if (one.level === other.level) expect(one.b <= other.a || other.b <= one.a).toBe(true)
        if (one.level > other.level) expect(one.x <= other.a || one.x >= other.b).toBe(true)
      }
    // Perto da ponta, o nome vira para dentro.
    expect(forks.find((f) => f.id === '7')).toMatchObject({ toLeft: true })
    expect(forks.every((f) => f.a >= 0 && f.b <= 1000)).toBe(true)
  })

  it('a que falta decidir tem lugar antes da já decidida', () => {
    const items = ['a', 'b', 'c'].map((id) => ({ id, x: 400, width: 150 }))
    const late = { id: 'aberta', x: 380, width: 200, open: true }
    expect(placeForks([...items, late], 1000).map((f) => f.id)).toContain('aberta')
  })

  it('o nome encurta só até onde precisa', () => {
    const [wall, short] = placeForks(
      [
        { id: 'curta', x: 500, width: 200 },
        { id: 'longa', x: 360, width: 900 },
        ...['1', '2'].map((id) => ({ id, x: 500, width: 200 })),
      ],
      1000,
    ).filter((f) => ['curta', 'longa'].includes(f.id))
    expect(wall?.id).toBe('curta')
    expect(short).toMatchObject({ id: 'longa', width: 126 })
  })

  it('muitas no mesmo dia: três aparecem e as outras ficam fora', () => {
    const same = Array.from({ length: 5 }, (_, i) => ({ id: `${i}`, x: 400, width: 150 }))
    expect(placeForks(same, 1000).map((f) => f.level)).toEqual([0, 1, 2])
  })
})

describe('a estrada em pé', () => {
  it('as feitas primeiro e as atrasadas à vista; com muitas, guarda a proporção', () => {
    const late = task({ due_at: '2026-12-20T00:00:00.000Z' })
    expect(rungsOf([task(), late, done('2026-12-22')], clock)).toEqual(['done', 'late', 'open'])
    const many = [
      ...Array.from({ length: 30 }, () => done('2026-12-22')),
      ...Array.from({ length: 30 }, () => task()),
    ]
    const rungs = rungsOf(many, clock)
    expect(rungs).toHaveLength(14)
    expect(rungs.filter((kind) => kind === 'done')).toHaveLength(7)
  })
})

describe('as decisões', () => {
  const decision = (id: string, patch: Partial<Decision> = {}) =>
    ({
      id,
      project_id: 'p1',
      milestone_id: null,
      question: `Dúvida ${id}`,
      options: ['Uma', 'Outra'],
      choice: null,
      reason: '',
      due_on: null,
      decided_at: null,
      deleted_at: null,
      created_at: noon('2026-12-20'),
      ...patch,
    }) as Decision

  it('em aberto, o prazo mais perto vem primeiro; decididas, a mais recente', () => {
    const all = [
      decision('sem prazo'),
      decision('longe', { due_on: '2027-01-09' }),
      decision('perto', { due_on: '2026-12-26' }),
      decision('antiga', { choice: 'Uma', decided_at: noon('2026-12-10') }),
      decision('nova', { choice: 'Outra', decided_at: noon('2026-12-21') }),
    ]
    expect(openOnes(all).map((d) => d.id)).toEqual(['perto', 'longe', 'sem prazo'])
    expect(decidedOnes(all).map((d) => d.id)).toEqual(['nova', 'antiga'])
  })

  it('o prazo se lê como se fala', () => {
    const at = (day: string | null) => limitText(day, clock.today)?.text
    expect(at(null)).toBeUndefined()
    expect(at('2026-12-23')).toBe('Decidir hoje')
    expect(at('2026-12-24')).toBe('Decidir até amanhã')
    expect(at('2026-12-26')).toBe('Decidir até sábado')
    expect(at('2027-01-05')).toBe('Decidir até 5 jan')
    expect(limitText('2026-12-22', clock.today)).toEqual({ text: '! Era para ontem', late: true })
    expect(whenText(noon('2026-12-22'), clock)).toBe('Ontem')
  })

  it('o filtro de marco vale também para elas, e marco excluído conta como sem marco', () => {
    const all = [decision('a', { milestone_id: 'm1' }), decision('b'), decision('c', { milestone_id: 'foi' })]
    const ids = new Set(['m1'])
    expect(decisionsIn(all, 'm1', ids).map((d) => d.id)).toEqual(['a'])
    expect(decisionsIn(all, 'none', ids).map((d) => d.id)).toEqual(['b', 'c'])
    expect(decisionsIn(all, 'all', ids)).toHaveLength(3)
  })

  it('na estrada: o dia em que foi tomada, o prazo ou, sem prazo, hoje', () => {
    expect(decisionDay(decision('a'), clock)).toBe(clock.today)
    expect(decisionDay(decision('a', { due_on: '2026-12-30' }), clock)).toBe('2026-12-30')
    expect(decisionDay(decision('a', { choice: 'Uma', decided_at: noon('2026-12-10') }), clock)).toBe(
      '2026-12-10',
    )
  })

  it('opção em branco, repetida ou a sétima não entra', () => {
    expect(withOption(['Uma'], '  Outra   coisa ')).toEqual(['Uma', 'Outra coisa'])
    expect(withOption(['Uma'], ' uma')).toBeNull()
    expect(withOption(['Uma'], '  ')).toBeNull()
    expect(withOption(['1', '2', '3', '4', '5', '6'], 'Sétima')).toBeNull()
  })
})

describe('os arquivos', () => {
  it('diz o tamanho como se lê', () => {
    expect([1, 340_000, 2_400_000, 43_100_000, 999_600_000].map(sizeText)).toEqual([
      '1 KB',
      '340 KB',
      '2,4 MB',
      '43 MB',
      '1 GB',
    ])
  })

  it('recusa o que passa de 50 MB, o vazio e o que não cabe em 1 GB', () => {
    const file = (name: string, size: number) => ({ name, size })
    expect(sortUploads([file('a.pdf', 100), file('filme.mov', MAX_FILE + 1)], 0)).toEqual({
      fit: [file('a.pdf', 100)],
      refused: 'filme.mov passa de 50 MB. Guarde o link dele',
      emptying: false,
    })
    expect(sortUploads([file('nada.txt', 0)], 0).refused).toBe('nada.txt está vazio')
    const almost = QUOTA - 10_000_000
    expect(sortUploads([file('a', 9_000_000), file('b.zip', 5_000_000)], almost)).toEqual({
      fit: [file('a', 9_000_000)],
      refused: 'b.zip não cabe: restam 1 MB de 1 GB',
      emptying: false,
    })
    // O que está na lixeira conta, e a pessoa fica sabendo que pode esvaziar.
    expect(sortUploads([file('b.zip', 20_000_000)], almost, 300_000_000)).toEqual({
      fit: [],
      refused: 'b.zip não cabe: restam 10 MB de 1 GB, e a lixeira ocupa 300 MB',
      emptying: true,
    })
  })

  it('o nome cabe no banco sem perder a extensão', () => {
    expect(safeName(' Contrato\n.pdf ')).toBe('Contrato.pdf')
    expect(safeName('')).toBe('Arquivo')
    const long = safeName(`${'a'.repeat(300)}.xlsx`)
    expect(long).toHaveLength(200)
    expect(long.endsWith('.xlsx')).toBe(true)
    expect([extensionOf('a.b.pdf'), extensionOf('.env'), extensionOf('LEIAME')]).toEqual(['PDF', '', ''])
  })

  it('só abre na aba o que o navegador mostra sem rodar nada', () => {
    expect(['application/pdf', 'image/png', 'text/plain'].every(opensInTab)).toBe(true)
    expect(['text/html', 'image/svg+xml', 'application/zip', ''].some(opensInTab)).toBe(false)
  })
})
