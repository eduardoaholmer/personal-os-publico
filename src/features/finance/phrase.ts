import { addDays, weekdayOf } from '@/lib/dates'
import { normalize } from '@/lib/parse-capture'

import { guessCategory, merchantKey } from './merchants'
import { toCents } from './money'
import { addMonths, dayIn, monthOf } from './months'
import { type Account, type Category, type Entry } from './types'

/**
 * Lê uma frase como "mercado 82,40 ontem", "tênis 300 em 3x no cartão", "+ 1200 freela" ou
 * "internet 119,90 todo dia 23". O que sobra vira a descrição.
 */
export type Phrase = {
  description: string
  cents: number | null
  kind: 'out' | 'in'
  day: string
  category: { id: string; from: 'name' | 'learned' | 'guess' } | null
  /** Pediu cartão. Sem `id`, é porque nenhum cartão foi cadastrado. */
  card: { id: string | null } | null
  installments: number | null
  /** Repete todo mês, no dia dito ("todo dia 23") ou, sem ele, no do lançamento. */
  monthly: { day: number; asked: boolean } | null
}

export type PhraseContext = {
  today: string
  categories: Category[]
  cards: Account[]
  /** Lançamentos anteriores, do mais novo para o mais velho: ensinam a categoria. */
  history: Entry[]
}

const WEEKDAYS = [
  'dom(?:ingo)?',
  'seg(?:unda)?',
  'ter(?:ca)?',
  'qua(?:rta)?',
  'qui(?:nta)?',
  'sex(?:ta)?',
  'sab(?:ado)?',
]
const END = String.raw`(?![\p{L}\p{N}])`
const START = String.raw`(?<![\p{L}\p{N}])`
const word = (pattern: string) => new RegExp(START + `(?:${pattern})` + END, 'u')
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const AMOUNT = String.raw`\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?`

export function readPhrase(input: string, context: PhraseContext): Phrase {
  const { today, categories, cards, history } = context
  // Uma letra por posição: os trechos achados sem acento valem no texto original.
  const text = input.normalize('NFC')
  const plain = normalize(text)
  const taken: Array<[number, number]> = []

  /** Acha o padrão fora do que já foi lido e reserva o trecho. */
  function take(pattern: RegExp, accept: (m: RegExpExecArray) => boolean = () => true) {
    const all = new RegExp(pattern.source, `${pattern.flags.replace('g', '')}g`)
    for (let m = all.exec(plain); m; m = all.exec(plain)) {
      const [start, end] = [m.index, m.index + m[0].length]
      if (m[0] === '') all.lastIndex += 1
      else if (!taken.some(([a, b]) => start < b && end > a) && accept(m)) {
        taken.push([start, end])
        return m
      }
    }
    return null
  }

  let monthly: Phrase['monthly'] = null
  const repeat = take(word(String.raw`todo\s+(?:o\s+)?(?:mes|dia\s+(\d{1,2}))|por\s+mes|mensal(?:mente)?`))

  let day = today
  // A primeira leitura que servir vale; as outras nem tentam.
  const ways: Array<[RegExp, (m: RegExpExecArray) => boolean]> = [
    [
      word('hoje|ontem|anteontem'),
      (m) => {
        day = addDays(today, m[0] === 'hoje' ? 0 : m[0] === 'ontem' ? -1 : -2)
        return true
      },
    ],
    [
      word(String.raw`(\d{1,2})/(\d{1,2})(?:/(\d{4}|\d{2}))?`),
      (m) => {
        const [d, month] = [Number(m[1]), Number(m[2])]
        if (d < 1 || d > 31 || month < 1 || month > 12) return false
        const year = m[3] ? Number(m[3].padStart(4, '20')) : Number(today.slice(0, 4))
        const key = (y: number) => dayIn(`${y}-${String(month).padStart(2, '0')}-01`, d)
        // "28/12" escrito em janeiro é o dezembro que passou.
        day = !m[3] && key(year) > addDays(today, 60) ? key(year - 1) : key(year)
        return true
      },
    ],
    [
      word(String.raw`(?:no\s+)?dia\s+(\d{1,2})`),
      (m) => {
        const d = Number(m[1])
        if (d < 1 || d > 31) return false
        const here = monthOf(today)
        // O dia mais recente com esse número: o que ainda não chegou é o do mês passado.
        day = d <= Number(today.slice(8)) ? dayIn(here, d) : dayIn(addMonths(here, -1), d)
        return true
      },
    ],
    [
      word(`(?:n[oa]\\s+)?(?:${WEEKDAYS.map((w) => `(${w})`).join('|')})(?:-feira)?`),
      (m) => {
        const weekday = m.slice(1).findIndex(Boolean)
        day = addDays(today, -((weekdayOf(today) - weekday + 7) % 7 || 7))
        return true
      },
    ],
  ]
  ways.some(([pattern, accept]) => take(pattern, accept))
  if (repeat) {
    const due = Number(repeat[1] ?? 0)
    const asked = due >= 1 && due <= 31
    monthly = { day: asked ? due : Number(day.slice(8)), asked }
  }

  const times = take(word(String.raw`(?:em\s+)?(\d{1,2})\s*(?:x|vezes|parcelas)`), (m) => {
    const n = Number(m[1])
    return n >= 2 && n <= 48
  })
  const installments = times ? Number(times[1]) : null

  const cents = readAmount()
  function readAmount() {
    const m =
      take(new RegExp(String.raw`r\$\s*(${AMOUNT})(\s*mil)?` + END, 'u')) ??
      take(new RegExp(START + String.raw`(${AMOUNT})(\s*mil)?\s*(?:reais|real|conto)` + END, 'u')) ??
      take(new RegExp(START + String.raw`(\d{1,3}(?:\.\d{3})*,\d{1,2}|\d+[.,]\d{1,2})()` + END, 'u')) ??
      take(new RegExp(START + String.raw`(${AMOUNT})(\s*mil)?` + END, 'u'))
    const value = m?.[1] ? toCents(m[1]) : null
    return value ? value * (m?.[2] ? 1000 : 1) : null
  }

  let card: Phrase['card'] = null
  const named = [...cards]
    .sort((a, b) => b.name.length - a.name.length)
    .find((c) =>
      take(
        word(String.raw`(?:(?:n[oa]|com\s+o)\s+)?(?:cartao\s+)?(?:d[oa]\s+)?${escape(normalize(c.name))}`),
      ),
    )
  if (named) card = { id: named.id }
  else if (
    take(word(String.raw`(?:(?:n[oa]|com\s+o)\s+)?(?:cartao(?:\s+de\s+credito)?|credito)`)) ||
    installments
  )
    card = { id: lastCard(cards, history) }
  // Conta que se repete é paga por fora do cartão: a do cartão já aparece na fatura.
  if (monthly) card = null

  let kind: Phrase['kind'] = 'out'
  if (take(/^\s*\+|(?<=\s)\+(?=\s*\d)/u) ?? take(word('entrada|entrou'))) kind = 'in'
  else if (word('recebi(?:do|da)?|salario|reembolso|rendimentos?').test(plain)) kind = 'in'

  const rest = leftover(text, taken)
  const category = kind === 'in' ? null : pickCategory(rest, categories, history)
  const name = categories.find((c) => c.id === category?.id)?.name
  const description = rest ? rest.charAt(0).toLocaleUpperCase('pt-BR') + rest.slice(1) : (name ?? '')
  return { description, cents, kind, day, category, card, installments, monthly }
}

/** O texto sem os trechos lidos e sem as palavras que ficaram soltas nas pontas. */
function leftover(text: string, taken: Array<[number, number]>) {
  let out = ''
  let cursor = 0
  for (const [start, end] of [...taken].sort((a, b) => a[0] - b[0])) {
    out += `${text.slice(cursor, start)} `
    cursor = end
  }
  out = (out + text.slice(cursor)).replace(/\s+/g, ' ').trim()
  const loose = /^(?:[-–,.:;]+|de|do|da|em|no|na|por|com|e)\s+|\s+(?:[-–,.:;]+|de|do|da|em|no|na|por|com|e)$/i
  while (loose.test(out)) out = out.replace(loose, '')
  return out.replace(/^[-–,.:;\s]+|[-–,.:;\s]+$/g, '')
}

/** O cartão usado por último; sem histórico, o primeiro. */
const lastCard = (cards: Account[], history: Entry[]) =>
  (history.find((e) => cards.some((c) => c.id === e.account_id))?.account_id ?? cards[0]?.id) || null

export function pickCategory(
  description: string,
  categories: Category[],
  history: Entry[],
): Phrase['category'] {
  if (!description) return null
  // "Mercado Livre" não é mercado.
  const plain = normalize(description).replace(/mercado (?=livre|pago)/g, 'mercado')
  const named = categories.find((c) => word(escape(normalize(c.name))).test(plain))
  if (named) return { id: named.id, from: 'name' }
  const key = merchantKey(description)
  const learned = key
    ? history.find((e) => e.category_id && !e.deleted_at && merchantKey(e.description) === key)?.category_id
    : null
  if (learned && categories.some((c) => c.id === learned)) return { id: learned, from: 'learned' }
  const guess = guessCategory(description, categories)
  return guess ? { id: guess.id, from: 'guess' } : null
}
