import { describe, expect, it } from 'vitest'

import { type WorkoutDraft } from './draft'
import { draftOf, moveExercise, newExercise, readDraft } from './draft'
import {
  clock,
  doneSince,
  expectedMinutes,
  finishTime,
  nextExercise,
  nextSet,
  nextWorkout,
  restUntil,
  runningSession,
  setsLabel,
  suggestion,
  volumeOf,
  withEntry,
  withLoads,
} from './logic'
import { type Entry, type Exercise, type Workout, type WorkoutSession } from './types'

const TZ = 'America/Sao_Paulo'
const exercise = (id: string, patch: Partial<Exercise> = {}): Exercise => ({
  id,
  name: id,
  muscle: '',
  sets: 3,
  reps: 10,
  kg: 20,
  rest: 90,
  ...patch,
})
const entry = (exerciseId: string, n: number, patch: Partial<Entry> = {}): Entry => ({
  exercise: exerciseId,
  name: exerciseId,
  n,
  reps: 10,
  kg: 20,
  at: `2026-12-22T10:0${n}:00.000Z`,
  ...patch,
})
const session = (patch: Partial<WorkoutSession> = {}): WorkoutSession => ({
  id: 's',
  user_id: 'u1',
  workspace_id: 'w1',
  workout_id: 'a',
  name: 'Treino A',
  plan: [exercise('Supino'), exercise('Remada', { sets: 2 })],
  entries: [],
  notes: '',
  started_at: '2026-12-22T10:00:00.000Z',
  finished_at: null,
  deleted_at: null,
  created_at: '',
  updated_at: '',
  ...patch,
})
const workout = (id: string, patch: Partial<Workout> = {}): Workout => ({
  id,
  user_id: 'u1',
  workspace_id: 'w1',
  name: `Treino ${id}`,
  focus: '',
  exercises: [exercise('Supino')],
  position: 0,
  deleted_at: null,
  created_at: '',
  updated_at: '',
  ...patch,
})
const done = (workoutId: string, day: string, entries: Entry[] = [], minutes = 50) =>
  session({
    id: `${workoutId}-${day}`,
    workout_id: workoutId,
    entries,
    started_at: `${day}T10:00:00.000Z`,
    finished_at: new Date(Date.parse(`${day}T10:00:00.000Z`) + minutes * 60_000).toISOString(),
  })

describe('treino em andamento', () => {
  it('a próxima série é a primeira por fazer, mesmo pulando uma', () => {
    const s = session({ entries: [entry('Supino', 1), entry('Supino', 3)] })
    expect(nextSet(s, exercise('Supino'))).toBe(2)
    expect(nextSet({ ...s, entries: [...s.entries, entry('Supino', 2)] }, exercise('Supino'))).toBeNull()
  })

  it('o próximo exercício dá a volta e ignora os completos', () => {
    const all = [entry('Remada', 1), entry('Remada', 2)]
    expect(nextExercise(session(), 'Supino')?.id).toBe('Remada')
    expect(nextExercise(session({ entries: all }), 'Remada')?.id).toBe('Supino')
    expect(nextExercise(session({ entries: all }), 'Supino')).toBeUndefined()
  })

  it('a série abre com a carga da anterior; a primeira, com a da ficha', () => {
    const s = session({ entries: [entry('Supino', 1, { reps: 8, kg: 24 })] })
    expect(suggestion(session(), exercise('Supino'), 1)).toEqual({ reps: 10, kg: 20 })
    expect(suggestion(s, exercise('Supino'), 2)).toEqual({ reps: 10, kg: 24 })
    expect(suggestion(s, exercise('Supino'), 1)).toEqual({ reps: 8, kg: 24 })
  })

  it('corrigir uma série troca os valores e guarda o horário', () => {
    const list = withEntry(
      [entry('Supino', 1), entry('Supino', 2)],
      entry('Supino', 1, { reps: 7, at: 'depois' }),
    )
    expect(list).toHaveLength(2)
    expect(list.find((e) => e.n === 1)).toEqual(entry('Supino', 1, { reps: 7 }))
  })

  it('o descanso conta da última série e some com o treino completo', () => {
    const s = session({ entries: [entry('Supino', 1), entry('Supino', 2)] })
    expect(restUntil(s)?.endsAt).toBe(Date.parse('2026-12-22T10:03:30Z'))
    expect(restUntil(session())).toBeNull()
    const plan = [exercise('Supino', { sets: 2 })]
    expect(restUntil({ ...s, plan })).toBeNull()
    expect(restUntil({ ...s, plan: [exercise('Supino', { rest: 0 })] })).toBeNull()
  })

  it('esquecido aberto, o treino termina na última série', () => {
    const s = session({ entries: [entry('Supino', 2)] })
    expect(finishTime(s, new Date('2026-12-22T10:20:00Z'))).toBe('2026-12-22T10:20:00.000Z')
    expect(finishTime(s, new Date('2026-12-23T09:00:00Z'))).toBe('2026-12-22T10:02:00.000Z')
  })

  it('a ficha fica com a maior carga feita; exercício não feito não muda', () => {
    const list = withLoads(
      [exercise('Supino'), exercise('Remada', { kg: 30 })],
      [entry('Supino', 1, { kg: 22 }), entry('Supino', 2, { kg: 24 }), entry('Supino', 3, { kg: 22 })],
    )
    expect(list.map((e) => e.kg)).toEqual([24, 30])
  })
})

describe('histórico', () => {
  it('resume séries iguais e diferentes', () => {
    expect(setsLabel([entry('S', 1), entry('S', 2), entry('S', 3)])).toBe('3 × 10 · 20 kg')
    expect(setsLabel([entry('S', 2, { reps: 8, kg: 22.5 }), entry('S', 1)])).toBe('10, 8 reps · 20 a 22,5 kg')
    expect(setsLabel([entry('S', 1, { kg: 0 })])).toBe('1 × 10 · sem carga')
    expect(volumeOf([entry('S', 1), entry('S', 2, { reps: 5, kg: 2.5 })])).toBe(212.5)
  })

  it('o rodízio segue a ordem das fichas e volta ao começo', () => {
    const fichas = [workout('a'), workout('b'), workout('c')]
    expect(nextWorkout(fichas, [])?.id).toBe('a')
    expect(nextWorkout(fichas, [done('b', '2026-12-20'), done('a', '2026-12-18')])?.id).toBe('c')
    expect(nextWorkout(fichas, [done('c', '2026-12-20')])?.id).toBe('a')
    // Ficha apagada não trava o rodízio.
    expect(nextWorkout(fichas, [done('velha', '2026-12-21'), done('a', '2026-12-20')])?.id).toBe('b')
    expect(nextWorkout([], [])).toBeUndefined()
  })

  it('duração: média do que foi feito ou estimativa das séries', () => {
    expect(expectedMinutes(workout('a', { exercises: [exercise('S', { sets: 4 })] }), [])).toBe(10)
    expect(
      expectedMinutes(workout('a'), [done('a', '2026-12-01', [], 48), done('a', '2026-12-05', [], 60)]),
    ).toBe(55)
  })

  it('treinos da semana no fuso do perfil', () => {
    // 01:00 UTC de segunda ainda é domingo em São Paulo.
    const late = session({ started_at: '2026-12-21T01:00:00Z', finished_at: '2026-12-21T02:00:00Z' })
    expect(doneSince([late], '2026-12-21', TZ)).toBe(0)
    expect(doneSince([late], '2026-12-20', TZ)).toBe(1)
  })

  it('só o treino sem fim está em andamento', () => {
    expect(runningSession([done('a', '2026-12-20'), session()])?.id).toBe('s')
    expect(runningSession([done('a', '2026-12-20')])).toBeUndefined()
  })

  it('cronômetro', () => {
    expect([clock(0), clock(72_000), clock(3_727_000)]).toEqual(['0:00', '1:12', '1:02:07'])
  })
})

describe('formulário da ficha', () => {
  const draft = (patch: Partial<WorkoutDraft> = {}): WorkoutDraft => ({
    name: ' Treino A ',
    focus: '',
    workspaceId: 'w1',
    exercises: [{ ...newExercise(), id: 'e1', name: 'Remada ', kg: '42,5' }],
    ...patch,
  })

  it('lê vírgula decimal, apara o texto e aceita sem carga', () => {
    const result = readDraft(draft())
    expect(result).toMatchObject({
      fields: {
        name: 'Treino A',
        exercises: [{ id: 'e1', name: 'Remada', kg: 42.5, sets: 3, reps: 10, rest: 90 }],
      },
    })
    expect(readDraft(draft({ exercises: [{ ...newExercise(), name: 'Barra' }] }))).toMatchObject({
      fields: { exercises: [{ kg: 0 }] },
    })
  })

  it('aponta o que falta em cada exercício', () => {
    const bad = { ...newExercise(), id: 'e2', name: 'Rosca', sets: '2,5' }
    const result = readDraft(draft({ name: ' ', exercises: [{ ...newExercise(), id: 'e1' }, bad] }))
    expect(result).toEqual({
      errors: {
        name: expect.stringContaining('nome à ficha'),
        byExercise: { e1: 'Dê um nome ao exercício.', e2: 'Confira séries: de 1 a 20.' },
      },
    })
    expect(readDraft(draft({ exercises: [] }))).toMatchObject({ errors: { exercises: expect.any(String) } })
  })

  it('abre a ficha salva e reordena', () => {
    const list = draftOf(
      workout('a', { exercises: [exercise('1', { kg: 22.5 }), exercise('2')] }),
      '',
    ).exercises
    expect(list[0]?.kg).toBe('22,5')
    expect(moveExercise(list, '2', -1).map((e) => e.id)).toEqual(['2', '1'])
    expect(moveExercise(list, '1', -1)).toBe(list)
  })
})
