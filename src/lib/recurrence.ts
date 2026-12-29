import { addDays, daysBetween, weekdayOf } from './dates.ts'

/**
 * Recorrência em RRULE (subconjunto): FREQ=DAILY|WEEKLY|MONTHLY|YEARLY, INTERVAL,
 * BYDAY (semanal) e BYMONTHDAY (mensal). Trabalha com dias de calendário ("2026-12-19");
 * a hora, quando houver, é mantida por quem chama.
 */
export type Rule = {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'
  interval: number
  byDay?: number[]
  byMonthDay?: number
}

const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

export function parseRule(text: string): Rule | null {
  const parts = Object.fromEntries(
    text
      .split(';')
      .map((part) => part.split('='))
      .filter((kv): kv is [string, string] => kv.length === 2),
  )
  const freq = parts.FREQ
  if (freq !== 'DAILY' && freq !== 'WEEKLY' && freq !== 'MONTHLY' && freq !== 'YEARLY') return null
  const interval = parts.INTERVAL ? Number(parts.INTERVAL) : 1
  if (!Number.isInteger(interval) || interval < 1) return null
  const rule: Rule = { freq, interval }
  if (parts.BYDAY) {
    const days = parts.BYDAY.split(',').map((code) => DAY_CODES.indexOf(code))
    if (days.some((d) => d < 0)) return null
    rule.byDay = [...new Set(days)].sort()
  }
  if (parts.BYMONTHDAY) {
    const day = Number(parts.BYMONTHDAY)
    if (!Number.isInteger(day) || day < 1 || day > 31) return null
    rule.byMonthDay = day
  }
  return rule
}

export function formatRule(rule: Rule): string {
  const parts = [`FREQ=${rule.freq}`]
  if (rule.interval > 1) parts.push(`INTERVAL=${rule.interval}`)
  if (rule.byDay?.length) parts.push(`BYDAY=${rule.byDay.map((d) => DAY_CODES[d]).join(',')}`)
  if (rule.byMonthDay) parts.push(`BYMONTHDAY=${rule.byMonthDay}`)
  return parts.join(';')
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function key(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Segunda-feira da semana do dia (semana ISO), para contar intervalos de semanas. */
function mondayOf(day: string): string {
  return addDays(day, -((weekdayOf(day) + 6) % 7))
}

/** Próximo dia da regra, estritamente depois de `from`. */
function step(rule: Rule, from: string, anchor: string): string {
  const [y, m, d] = from.split('-').map(Number) as [number, number, number]
  switch (rule.freq) {
    case 'DAILY':
      return addDays(from, rule.interval)
    case 'WEEKLY': {
      if (!rule.byDay?.length) return addDays(from, 7 * rule.interval)
      let candidate = addDays(from, 1)
      for (let i = 0; i < 7 * rule.interval + 7; i++) {
        const weeks = daysBetween(mondayOf(anchor), mondayOf(candidate)) / 7
        if (weeks % rule.interval === 0 && rule.byDay.includes(weekdayOf(candidate))) return candidate
        candidate = addDays(candidate, 1)
      }
      return candidate
    }
    case 'MONTHLY': {
      const wanted = rule.byMonthDay ?? Number(anchor.slice(8, 10))
      const total = y * 12 + (m - 1) + rule.interval
      const year = Math.floor(total / 12)
      const month = (total % 12) + 1
      // Mês sem o dia 31 (ou 30, 29): usa o último dia do mês.
      const next = key(year, month, Math.min(wanted, daysInMonth(year, month)))
      // Se o dia atual ainda não chegou ao dia pedido neste mês, vale este mês.
      const sameMonth = key(y, m, Math.min(wanted, daysInMonth(y, m)))
      return rule.interval === 1 && sameMonth > from && d < wanted ? sameMonth : next
    }
    case 'YEARLY': {
      const [, am, ad] = anchor.split('-').map(Number) as [number, number, number]
      const year = y + rule.interval
      return key(year, am, Math.min(ad, daysInMonth(year, am)))
    }
  }
}

/**
 * Próxima ocorrência depois de `due` que não caia antes de `notBefore` (hoje):
 * uma tarefa recorrente atrasada pula as ocorrências que já passaram.
 */
export function nextOccurrence(ruleText: string, due: string, notBefore?: string): string | null {
  const rule = parseRule(ruleText)
  if (!rule) return null
  let candidate = step(rule, due, due)
  for (let i = 0; i < 5000 && notBefore && candidate < notBefore; i++) candidate = step(rule, candidate, due)
  return candidate
}

function monthsBetween(a: string, b: string): number {
  return (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7))
}

/**
 * Uma série que começa em `start` acontece em `day`? Conta direta, sem percorrer as
 * ocorrências. A mesma conta de private.rule_occurs no banco: mudou aqui, muda lá.
 */
export function occursOn(ruleText: string, start: string, day: string): boolean {
  if (day < start) return false
  // O primeiro dia sempre vale, mesmo fora da regra (como no Google).
  if (day === start) return true
  const rule = parseRule(ruleText)
  if (!rule) return false
  const dayOfMonth = Number(day.slice(8, 10))
  const last = daysInMonth(Number(day.slice(0, 4)), Number(day.slice(5, 7)))
  switch (rule.freq) {
    case 'DAILY':
      return daysBetween(start, day) % rule.interval === 0
    case 'WEEKLY':
      return (
        (daysBetween(mondayOf(start), mondayOf(day)) / 7) % rule.interval === 0 &&
        (rule.byDay ?? [weekdayOf(start)]).includes(weekdayOf(day))
      )
    case 'MONTHLY':
      return (
        monthsBetween(start, day) % rule.interval === 0 &&
        dayOfMonth === Math.min(rule.byMonthDay ?? Number(start.slice(8, 10)), last)
      )
    case 'YEARLY':
      return (
        monthsBetween(start, day) % (12 * rule.interval) === 0 &&
        dayOfMonth === Math.min(Number(start.slice(8, 10)), last)
      )
  }
}

/** A regra presa ao dia `from` passa a valer para `to`: "toda terça" vira "toda quarta". */
export function shiftRule(ruleText: string, from: string, to: string): string {
  const rule = parseRule(ruleText)
  if (!rule) return ruleText
  if (rule.byDay?.length === 1 && rule.byDay[0] === weekdayOf(from)) rule.byDay = [weekdayOf(to)]
  if (rule.byMonthDay === Number(from.slice(8, 10))) rule.byMonthDay = Number(to.slice(8, 10))
  return formatRule(rule)
}

const LONG_DAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

/** "Todo dia", "Dias úteis", "Toda semana, sábado", "Todo mês, dia 18", "A cada 2 semanas, segunda". */
export function describeRule(ruleText: string | null | undefined): string {
  if (!ruleText) return 'Não se repete'
  const rule = parseRule(ruleText)
  if (!rule) return 'Regra personalizada'
  const n = rule.interval
  switch (rule.freq) {
    case 'DAILY':
      return n === 1 ? 'Todo dia' : `A cada ${n} dias`
    case 'WEEKLY': {
      const days = rule.byDay ?? []
      if (n === 1 && days.join() === '1,2,3,4,5') return 'Dias úteis'
      const names = days.map((d) => LONG_DAYS[d]).join(', ')
      const head = n === 1 ? 'Toda semana' : `A cada ${n} semanas`
      return names ? `${head}, ${names}` : head
    }
    case 'MONTHLY': {
      const head = n === 1 ? 'Todo mês' : `A cada ${n} meses`
      return rule.byMonthDay ? `${head}, dia ${rule.byMonthDay}` : head
    }
    case 'YEARLY':
      return n === 1 ? 'Todo ano' : `A cada ${n} anos`
  }
}

export type RecurrencePreset = { value: string; label: string }

/** Opções do seletor, montadas a partir do dia do prazo. */
export function recurrencePresets(due: string): RecurrencePreset[] {
  const weekday = weekdayOf(due)
  const day = Number(due.slice(8, 10))
  const options = [
    'FREQ=DAILY',
    'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
    `FREQ=WEEKLY;BYDAY=${DAY_CODES[weekday]}`,
    `FREQ=MONTHLY;BYMONTHDAY=${day}`,
    'FREQ=YEARLY',
  ]
  return options.map((value) => ({ value, label: describeRule(value) }))
}
