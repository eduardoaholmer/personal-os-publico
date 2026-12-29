import { type Exercise } from './types'

/** O que uma linha como "Supino reto 4x8 60kg" diz. O resto da linha é o nome. */
export type ExerciseLine = Omit<Exercise, 'id'>

export const MAX_EXERCISES = 40
const MAX_NAME = 120
/** Sem dizer nada, são 3 × 10 com 90 s de descanso, sem carga. */
const DEFAULTS = { sets: 3, reps: 10, kg: 0, rest: 90 }

const REST_WORD = String.raw`(?:(?:com\s+)?(?:descanso|pausa|intervalo)\s*:?\s*(?:de\s+)?)?`
/** "3 × 12", "3 séries de 12", "3x40s". Em "4x8-12" vale a mais alta; em "4x8 - 60s", o 60 é descanso. */
const COUNT = new RegExp(
  String.raw`(\d+)\s*(?:[x×]|s[ée]ries?\s+(?:de\s+)?)\s*` +
    String.raw`(?:(?:\d+\s*(?:-|–|a)\s*)(\d+)(?!\s*(?:s|seg|segundos|min|minutos)(?!\p{L}))|(\d+))` +
    String.raw`(?:\s*(?:reps?|repeti[çc][õo]es)|s(?:eg(?:undos)?)?)?(?![\p{L}\d])`,
  'iu',
)
const LOAD = /(?:(?<!\p{L})com\s+)?(\d+(?:[.,]\d+)?)\s*(?:kg|quilos?)(?!\p{L})/iu
const MINUTES = new RegExp(
  String.raw`(?<!\p{L})${REST_WORD}(\d+)\s*min(?:utos?)?(?:\s*(?:e\s+)?(\d+)\s*(?:s|seg|segundos)?)?(?!\p{L})`,
  'iu',
)
const SECONDS = new RegExp(String.raw`(?<!\p{L})${REST_WORD}(\d+)\s*(?:s|seg|segundos)(?!\p{L})`, 'iu')
/** Marcador ou numeração no começo: "- ", "• ", "1. ", "2) ". */
const BULLET = /^\s*(?:[-–•*·]+\s*|\d+\s*[.)º-]\s*)+/

const within = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Lê uma linha. Sem nome, ainda não é um exercício. */
export function readLine(text: string): ExerciseLine | null {
  let rest = text.normalize('NFC').replace(BULLET, '')
  const take = (pattern: RegExp) => {
    const found = pattern.exec(rest)
    if (found) rest = `${rest.slice(0, found.index)} ${rest.slice(found.index + found[0].length)}`
    return found
  }
  // A carga sai antes: em "4x12 - 120 kg", o 120 não é repetição.
  const load = take(LOAD)
  const count = take(COUNT)
  const minutes = take(MINUTES)
  const seconds = minutes ? null : take(SECONDS)

  const name = rest
    .replace(/[\s,;:|–—]+/g, ' ')
    .replace(/(?:^|\s)-+(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME)
  if (!/\p{L}/u.test(name)) return null
  return {
    name: name.charAt(0).toLocaleUpperCase('pt-BR') + name.slice(1),
    muscle: '',
    sets: within(Number(count?.[1] ?? DEFAULTS.sets), 1, 20),
    reps: within(Number(count?.[2] ?? count?.[3] ?? DEFAULTS.reps), 1, 200),
    kg: within(Math.round(Number(load?.[1]?.replace(',', '.') ?? DEFAULTS.kg) * 100) / 100, 0, 1000),
    rest: within(
      minutes ? Number(minutes[1]) * 60 + Number(minutes[2] ?? 0) : Number(seconds?.[1] ?? DEFAULTS.rest),
      0,
      900,
    ),
  }
}

/** Uma ficha inteira, uma linha por exercício. */
export const readLines = (text: string): ExerciseLine[] =>
  text
    .split('\n')
    .flatMap((line) => readLine(line) ?? [])
    .slice(0, MAX_EXERCISES)

/** "Treino A", ou a primeira letra livre depois dela. */
export function freeName(taken: string[]): string {
  const used = new Set(taken.map((name) => name.trim().toLocaleLowerCase('pt-BR')))
  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')
    if (!used.has(`treino ${letter.toLocaleLowerCase('pt-BR')}`)) return `Treino ${letter}`
  return `Treino ${taken.length + 1}`
}
