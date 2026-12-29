import { type Frequency, formatFrequency } from '@/lib/frequency'

/** O que uma frase como "meditar 3 vezes por semana às 7h" diz. */
export type HabitPhrase = { name: string; frequency: string; remindAt: string | null }

const MAX_NAME = 80
const NUMBERS = ['zero', 'uma', 'duas', 'tres', 'quatro', 'cinco', 'seis', 'sete']

// Fim de palavra. As frases são lidas com um espaço de cada lado, sem acento e em minúsculas.
const END = String.raw`(?=[\s,.;!?])`
const DAY = String.raw`(?:dom(?:ingos?)?|(?:seg(?:undas?)?|ter(?:cas?)?|qua(?:rtas?)?|qui(?:ntas?)?|sex(?:tas?)?)(?:-feiras?)?|sab(?:ados?)?)`
const DAY_STARTS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab']
const LEAD = String.raw`(?:toda|todo|todas\s+as|todos\s+os|nas?|nos?|as|aos)`
const JOIN = String.raw`(?:\s*,\s*(?:e\s+)?|\s+e\s+|\s*/\s*|\s+)`

const re = (source: string) => new RegExp(source + END)
const CLOCK_AS = re(
  String.raw`\s(?:as|a(?=\s+1\s?h))\s+(\d{1,2})(?:[:h](\d{2})|\s?h(?:oras?)?)?(?:\s+da\s+(manha|tarde|noite))?`,
)
/** Sem "às", "8h" costuma ser quanto dura ("dormir 8h"). Vale com dois-pontos ou a partir das 13h. */
const CLOCK_BARE = re(String.raw`\s(?:(\d{1,2}):(\d{2})|(1[3-9]|2[0-3])h(\d{2})?)`)
const TIMES = re(
  String.raw`\s(\d|${NUMBERS.join('|')})\s*(?:x|vez(?:es)?)\s*(?:(?:por|na|a|cada)\s+|/\s*)?semana`,
)
const WEEKLY = re(String.raw`\s(?:toda\s+semana|semanalmente)`)
const DAILY = re(String.raw`\s(?:todos?\s+(?:os\s+)?dias?|diariamente)`)
const WORKDAYS = re(String.raw`\s(?:(?:nos|em)\s+)?dias\s+uteis`)
const WEEKEND = re(String.raw`\s(?:(?:nos?|aos?|todo)\s+)?(?:fim|fins|final|finais)\s+de\s+semana`)
const RANGE = re(String.raw`\s(?:de\s+)?(${DAY})\s+(?:a|ate)\s+(${DAY})`)
const DAYS = new RegExp(String.raw`\s(${LEAD}\s+)?(${DAY}(?:${JOIN}(?:${LEAD}\s+)?${DAY})*)${END}`, 'g')
/** Estas também são outra coisa: "a segunda parte", "ter um tempo". */
const DOUBTFUL = /^(?:segunda|quarta|quinta|sexta|seg|ter|qua|qui|sex|dom|sab)$/

/** Sem acento e em minúsculas, com o mesmo comprimento: a posição vale para o texto original. */
const fold = (text: string) =>
  [...text]
    .map((char) => {
      const plain = char
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
      return plain.length === char.length ? plain : char
    })
    .join('')

const dayOf = (word: string) => DAY_STARTS.indexOf(word.slice(0, 3))

/** O que sobra é o nome. Sem nome, a frase ainda não é um hábito. */
export function readPhrase(text: string): HabitPhrase | null {
  let rest = ` ${text.normalize('NFC')} `
  const drop = (start: number, length: number) => {
    rest = `${rest.slice(0, start)} ${rest.slice(start + length)}`
  }
  /** Lê um pedaço e o tira da frase. `read` diz se ele fez sentido. */
  const take = (pattern: RegExp, read: (found: RegExpExecArray) => boolean) => {
    const found = pattern.exec(fold(rest))
    if (!found || !read(found)) return false
    drop(found.index, found[0].length)
    return true
  }

  let remindAt: string | null = null
  const setTime = (hour: number, minute: number) => {
    if (hour > 23 || minute > 59) return false
    remindAt = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
    return true
  }
  const spoken = take(CLOCK_AS, ([, hour, minute, part]) => {
    const late = (part === 'tarde' || part === 'noite') && Number(hour) < 12
    return setTime(Number(hour) + (late ? 12 : 0), Number(minute ?? 0))
  })
  if (!spoken)
    take(CLOCK_BARE, ([, hour, minute, evening, half]) =>
      setTime(Number(hour ?? evening), Number(minute ?? half ?? 0)),
    )

  let frequency: Frequency = { kind: 'daily' }
  const set = (next: Frequency) => {
    frequency = next
    return true
  }
  const setDays = (days: number[]) => set({ kind: 'days', days })
  const found =
    take(TIMES, ([, count = '']) => {
      const times = /\d/.test(count) ? Number(count) : NUMBERS.indexOf(count)
      return times > 0 && set(times < 7 ? { kind: 'week', times } : { kind: 'daily' })
    }) ||
    take(WEEKLY, () => set({ kind: 'week', times: 1 })) ||
    take(DAILY, () => set({ kind: 'daily' })) ||
    take(WORKDAYS, () => setDays([1, 2, 3, 4, 5])) ||
    take(WEEKEND, () => setDays([6, 0])) ||
    take(RANGE, ([, from = '', to = '']) => {
      const first = dayOf(from)
      const length = ((dayOf(to) - first + 7) % 7) + 1
      return setDays(Array.from({ length }, (_, i) => (first + i) % 7))
    })
  if (!found) {
    const plain = fold(rest)
    for (const match of plain.matchAll(DAYS)) {
      const [whole, lead, list = ''] = match
      const days = list.match(new RegExp(`${DAY}(?![a-z-])`, 'g')) ?? []
      const last = !plain.slice(match.index + whole.length).trim()
      const alone = days.length === 1 && !lead && DOUBTFUL.test(days[0] ?? '')
      if (alone && !(last && days[0] !== 'ter')) continue
      setDays(days.map(dayOf))
      drop(match.index, whole.length)
      break
    }
  }

  const name = rest
    .replace(/\s+/g, ' ')
    .replace(/(?:[\s,.;]+(?:e|de|as|às))*[\s,.;]*$/i, '')
    .trim()
    .slice(0, MAX_NAME)
    .trim()
  if (!name) return null
  return {
    name: name.charAt(0).toLocaleUpperCase('pt-BR') + name.slice(1),
    frequency: formatFrequency(frequency),
    remindAt,
  }
}
