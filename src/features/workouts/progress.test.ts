import { describe, expect, it } from 'vitest'

import { advice, loadStory, nextLoad, pastOf, recordsBySession, trainedWeek } from './progress'
import { type Exercise, type WorkoutSession } from './types'

const TZ = 'America/Sao_Paulo'
const supino: Exercise = { id: 'supino', name: 'Supino', muscle: '', sets: 3, reps: 10, kg: 50, rest: 90 }

/** Um treino encerrado só com este exercício: as repetições de cada série, na carga dada. */
function trained(
  day: string,
  kg: number | number[],
  reps = [10, 10, 10],
  { plan = supino, id = 'supino', name = 'Supino' }: { plan?: Exercise; id?: string; name?: string } = {},
): WorkoutSession {
  const at = `${day}T13:00:00.000Z`
  return {
    id: `${id}-${day}`,
    user_id: 'u1',
    workspace_id: 'w1',
    workout_id: 'a',
    name: 'Treino A',
    plan: [{ ...plan, id, name }],
    entries: reps.map((r, i) => ({
      exercise: id,
      name,
      n: i + 1,
      reps: r,
      kg: Array.isArray(kg) ? (kg[i] as number) : kg,
      at,
    })),
    notes: '',
    started_at: at,
    finished_at: `${day}T14:00:00.000Z`,
    deleted_at: null,
    created_at: '',
    updated_at: '',
  }
}
const past = (...sessions: WorkoutSession[]) => pastOf(sessions, supino)

describe('o que já foi feito de um exercício', () => {
  it('junta fichas diferentes pelo nome, sem acento nem maiúscula, e ignora o treino aberto', () => {
    const sessions = [
      trained('2026-12-10', 8, [10], { id: 'x1', name: 'Elevação lateral' }),
      trained('2026-12-14', 10, [10], { id: 'x2', name: 'elevacao lateral ' }),
      { ...trained('2026-12-20', 99, [10], { id: 'x1', name: 'Elevação lateral' }), finished_at: null },
    ]
    expect(pastOf(sessions, { id: 'x1', name: 'Elevação lateral' }).map((p) => p.kg)).toEqual([10, 8])
  })

  it('conta as repetições que faltaram, com a série pulada inteira', () => {
    expect(past(trained('2026-12-20', 50, [10, 9, 8]))[0]?.missed).toBe(3)
    expect(past(trained('2026-12-20', 50, [10, 12]))[0]?.missed).toBe(10)
    expect(past(trained('2026-12-20', 50, [12, 10, 11]))[0]?.missed).toBe(0)
  })
})

describe('subir a carga', () => {
  const full = (day: string, kg: number | number[] = 50) => trained(day, kg)

  it('só depois de dois treinos seguidos completos no peso da ficha', () => {
    expect(nextLoad(supino, past(full('2026-12-22')))).toBeNull()
    expect(nextLoad(supino, past(full('2026-12-22'), full('2026-12-19')))).toBe(52)
    expect(nextLoad(supino, past(full('2026-12-22'), trained('2026-12-19', 50, [10, 10, 9])))).toBeNull()
    expect(nextLoad(supino, past(trained('2026-12-22', 50, [10, 10]), full('2026-12-19')))).toBeNull()
  })

  it('outro peso não conta: nem mais leve, nem uma série só na carga da ficha', () => {
    expect(nextLoad(supino, past(full('2026-12-22'), full('2026-12-19', 48)))).toBeNull()
    expect(nextLoad(supino, past(full('2026-12-22', [48, 48, 50]), full('2026-12-19')))).toBeNull()
    // Já subiu a ficha e ainda não treinou com ela.
    expect(nextLoad({ ...supino, kg: 52 }, past(full('2026-12-22'), full('2026-12-19')))).toBeNull()
    // A pessoa baixou a ficha de propósito.
    expect(nextLoad({ ...supino, kg: 44 }, past(full('2026-12-22'), full('2026-12-19')))).toBeNull()
  })

  it('pede o que a ficha pede hoje e não existe sem carga', () => {
    const two = [full('2026-12-22'), full('2026-12-19')]
    expect(nextLoad({ ...supino, reps: 12 }, past(...two))).toBeNull()
    expect(nextLoad({ ...supino, sets: 4 }, past(...two))).toBeNull()
    expect(nextLoad({ ...supino, kg: 0 }, past(full('2026-12-22', 0), full('2026-12-19', 0)))).toBeNull()
    expect(
      nextLoad({ ...supino, kg: 1000 }, past(full('2026-12-22', 1000), full('2026-12-19', 1000))),
    ).toBeNull()
    expect(nextLoad({ ...supino, kg: 12.5 }, past(full('2026-12-22', 12.5), full('2026-12-19', 12.5)))).toBe(
      14.5,
    )
  })

  it('explica a carga de hoje', () => {
    const say = (exercise: Exercise, ...sessions: WorkoutSession[]) =>
      advice(exercise, past(...sessions)).join(' / ')
    expect(say(supino)).toBe('Primeira vez / Comece leve. A carga que você usar fica na ficha.')
    expect(say(supino, full('2026-12-22'), full('2026-12-19'))).toBe(
      'Dois treinos seguidos com tudo feito / Dá para tentar 52 kg.',
    )
    expect(say(supino, full('2026-12-22'))).toBe(
      'Tudo feito na última vez / Mais um treino assim e dá para subir de 50 kg.',
    )
    expect(say({ ...supino, reps: 12 }, full('2026-12-22'))).toBe(
      'Tudo feito na última vez / Com 3 × 12 em 50 kg por dois treinos, dá para subir.',
    )
    expect(say(supino, trained('2026-12-22', 50, [10, 10, 9]))).toBe(
      'Faltou 1 repetição na última vez / Hoje continua em 50 kg.',
    )
    expect(say({ ...supino, kg: 52 }, full('2026-12-22'))).toBe(
      'Hoje sobe para 52 kg / Na última vez foi 50 kg.',
    )
    expect(say({ ...supino, kg: 44 }, full('2026-12-22'))).toBe(
      'Hoje desce para 44 kg / Na última vez foi 50 kg.',
    )
    expect(say({ ...supino, kg: 0 }, trained('2026-12-22', 0, [10, 8, 8]))).toBe(
      'Faltaram 4 repetições na última vez / Sem carga, o que cresce são as repetições.',
    )
  })
})

describe('a história da carga', () => {
  const story = (...sessions: WorkoutSession[]) => loadStory(past(...sessions), '2026-12-25', TZ)

  it('de onde saiu e quando veio a maior', () => {
    expect(story()).toEqual(['Ainda sem treino', 'O primeiro treino começa a barra.'])
    expect(story(trained('2026-12-22', 50), trained('2026-12-12', 50), trained('2026-10-15', 42))).toEqual([
      'De 42 para 50 kg',
      'Em 10 semanas, 3 treinos. A maior carga saiu em 12 dez.',
    ])
  })

  it('a mesma carga, a volta e o peso do corpo', () => {
    expect(story(trained('2026-12-22', 50))).toEqual(['50 kg desde o começo', 'Em 1 semana, 1 treino.'])
    expect(story(trained('2026-12-22', 50), trained('2026-12-20', 54), trained('2026-12-18', 50))[0]).toBe(
      'De volta a 50 kg',
    )
    expect(story(trained('2026-12-22', 0))[0]).toBe('Sempre sem carga')
    expect(story(trained('2026-12-22', 0), trained('2026-12-20', 10))[0]).toBe('De 10 kg para sem carga')
    expect(story(trained('2026-12-25', 52), trained('2026-12-20', 50))[1]).toContain(
      'A maior carga saiu hoje.',
    )
  })
})

it('recorde é passar da própria maior carga; a primeira vez não conta', () => {
  const records = recordsBySession([
    trained('2026-12-22', 52, [10], { id: 'novo', name: 'SUPINO' }),
    trained('2026-12-20', 50),
    trained('2026-12-18', 48),
    trained('2026-12-16', 50),
  ])
  expect([...(records.get('supino-2026-12-16') ?? [])]).toEqual([])
  expect([...(records.get('supino-2026-12-20') ?? [])]).toEqual([])
  expect([...(records.get('novo-2026-12-22') ?? [])]).toEqual(['novo'])
})

it('a semana mostra os treinos de cada dia no fuso do perfil', () => {
  // 01:00 UTC de terça ainda é segunda em São Paulo.
  const late = { ...trained('2026-12-22', 50), started_at: '2026-12-22T01:00:00.000Z' }
  const week = trainedWeek([late, trained('2026-12-20', 50)], '2026-12-21', TZ)
  expect(week).toHaveLength(7)
  expect(week.filter((d) => d.names.length)).toEqual([{ day: '2026-12-21', names: ['Treino A'] }])
})
