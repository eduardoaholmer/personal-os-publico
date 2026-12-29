import { capital, listText } from './components/labels'
import { type DayPlan } from './days'
import { type MoneyFormat } from './hooks'
import { type MonthView } from './logic'
import { wholeDown } from './money'
import { dayNumber } from './months'
import { type Entry } from './types'
import { weekdayName } from '@/lib/dates'

/** "Mercado do bairro" vira "mercado do bairro" no meio da frase; "iFood" e "ABC" ficam como estão. */
const inline = (text: string) =>
  /^\p{Lu}\p{Ll}/u.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text

const MOST = 4
/** O que foi, sem repetir nome: "padaria, almoço e mais 2". */
export function whatText(entries: Entry[]) {
  const names = [...new Set(entries.map((e) => inline(e.description)))]
  if (names.length <= MOST) return listText(names)
  return `${names.slice(0, MOST - 1).join(', ')} e mais ${names.length - MOST + 1}`
}

/** O que teve num dia, numa frase: o começo em destaque e o resto. */
export function dayLine(view: MonthView, plan: DayPlan, money: MoneyFormat, day: number): [string, string] {
  const { phase, month, dues, income } = view
  const { today, spent, totals, could, next, share } = plan
  const key = `${month.slice(0, 8)}${String(day).padStart(2, '0')}`
  const now = phase === 'now'
  const name =
    now && day === today
      ? 'Hoje'
      : now && day === today - 1
        ? 'Ontem'
        : now && day === today + 1
          ? 'Amanhã'
          : `${capital(weekdayName(key).toLowerCase())}, ${day}`

  const out: string[] = []
  const cents = totals[day - 1] ?? 0
  const gone = whatText(spent[day - 1] ?? [])
  const ahead = phase === 'future' || (now && day > today)
  if (ahead) {
    const each = phase === 'future' ? share : next
    out.push(
      `${money.round(wholeDown(each))} para gastar${cents ? `, fora ${money.round(cents)} em ${gone}` : ''}.`,
    )
  } else {
    out.push(cents ? `${money.round(cents)} em ${gone}.` : 'nenhum gasto.')
    const had = could[day - 1] ?? 0
    if (now && day < today && income > 0)
      out.push(cents > had ? `Dava para ${money.round(wholeDown(had))}.` : 'Sobrou para os dias seguintes.')
  }

  const here = dues.filter((d) => dayNumber(d.day) === day)
  const open = here.filter((d) => !d.paidBy.length)
  if (here.length && !open.length) out.push(`Já pago: ${listText(here.map((d) => d.name))}.`)
  if (open.length) {
    const many = open.length > 1
    const verb = key < `${month.slice(0, 8)}${String(today).padStart(2, '0')}` || phase === 'past'
    out.push(
      `${listText(open.map((d) => d.name))} ${verb ? (many ? 'venceram' : 'venceu') : many ? 'vencem' : 'vence'} ${now && day === today ? 'hoje' : 'neste dia'}.`,
    )
  }
  return [name, out.join(' ')]
}
