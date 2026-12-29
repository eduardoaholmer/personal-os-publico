/** Datas sempre no fuso do perfil. No banco tudo é UTC. */
export const DEFAULT_TIME_ZONE = 'America/Sao_Paulo'

type LocalParts = { year: number; month: number; day: number; hour: number; minute: number; weekday: number }

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const partsFormatters = new Map<string, Intl.DateTimeFormat>()

/** Ano, mês, dia, hora, minuto e dia da semana (0 = domingo) do instante no fuso dado. */
export function localParts(date: Date, timeZone: string = DEFAULT_TIME_ZONE): LocalParts {
  let fmt = partsFormatters.get(timeZone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      weekday: 'short',
      hourCycle: 'h23',
    })
    partsFormatters.set(timeZone, fmt)
  }
  const out: Record<string, string> = {}
  for (const part of fmt.formatToParts(date)) out[part.type] = part.value
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    hour: Number(out.hour),
    minute: Number(out.minute),
    weekday: WEEKDAYS.indexOf(out.weekday ?? 'Sun'),
  }
}

/** "2026-12-19": o dia local, bom para comparar e agrupar. */
export function localDateKey(date: Date, timeZone: string = DEFAULT_TIME_ZONE): string {
  const { year, month, day } = localParts(date, timeZone)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Bom dia (5h–11h), Boa tarde (12h–17h) ou Boa noite. */
export function greetingFor(date: Date, timeZone: string = DEFAULT_TIME_ZONE): string {
  const { hour } = localParts(date, timeZone)
  if (hour >= 5 && hour < 12) return 'Bom dia'
  if (hour >= 12 && hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

function capitalize(text: string) {
  return text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)
}

/** "Sábado, 19 de dezembro". */
export function formatLongDate(date: Date, timeZone: string = DEFAULT_TIME_ZONE): string {
  return capitalize(
    new Intl.DateTimeFormat('pt-BR', { timeZone, weekday: 'long', day: 'numeric', month: 'long' }).format(
      date,
    ),
  )
}

/** Semana ISO 8601 (segunda a domingo) do dia local. */
export function isoWeek(date: Date, timeZone: string = DEFAULT_TIME_ZONE): number {
  const { year, month, day } = localParts(date, timeZone)
  const d = new Date(Date.UTC(year, month - 1, day))
  const weekday = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - weekday)
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1)
  return Math.ceil(((d.getTime() - yearStart) / 86_400_000 + 1) / 7)
}

// ---------- Dias como texto ("2026-12-19") ----------

/** Dia somado de n dias, sem fuso: aritmética de calendário. */
export function addDays(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Dias entre dois dias (b − a). */
export function daysBetween(a: string, b: string): number {
  const toUtc = (key: string) => {
    const [y, m, d] = key.split('-').map(Number) as [number, number, number]
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000)
}

/** Dia da semana (0 = domingo) de um dia de calendário. */
export function weekdayOf(key: string): number {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

/** "17:05" no fuso dado. */
export function localTime(date: Date, timeZone: string = DEFAULT_TIME_ZONE): string {
  const { hour, minute } = localParts(date, timeZone)
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/** Diferença do fuso para UTC, em ms, naquele instante (São Paulo: −3 h). */
function offsetAt(instant: number, timeZone: string): number {
  const p = localParts(new Date(instant), timeZone)
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(instant / 60_000) * 60_000
}

/** Instante de um dia e hora de parede no fuso dado ("2026-12-19", "17:00", São Paulo → 20:00Z). */
export function zonedToUtc(key: string, time: string, timeZone: string = DEFAULT_TIME_ZONE): Date {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  const [hh, mm] = time.split(':').map(Number) as [number, number]
  const wall = Date.UTC(y, m - 1, d, hh, mm)
  let instant = wall - offsetAt(wall, timeZone)
  // Segunda passada acerta a virada de horário de verão.
  instant = wall - offsetAt(instant, timeZone)
  return new Date(instant)
}

const shortWeekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const longWeekdays = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const shortMonths = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** "19 dez" (ou "19 dez 2027" fora do ano de referência). */
export function shortDate(key: string, referenceYear?: number): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  const base = `${d} ${shortMonths[m - 1]}`
  return referenceYear !== undefined && y !== referenceYear ? `${base} ${y}` : base
}

/**
 * Rótulo curto de um dia em relação a hoje: "Ontem", "Hoje", "Amanhã", "Seg, 21"
 * (dentro de uma semana) ou "4 jan".
 */
export function relativeDayLabel(key: string, today: string): string {
  const diff = daysBetween(today, key)
  if (diff === 0) return 'Hoje'
  if (diff === 1) return 'Amanhã'
  if (diff === -1) return 'Ontem'
  if (diff > 1 && diff < 7) return `${shortWeekdays[weekdayOf(key)]}, ${Number(key.slice(8, 10))}`
  return shortDate(key, Number(today.slice(0, 4)))
}

/** Rótulo longo: "Hoje, 19 dez", "Segunda, 21 dez", "4 jan 2027". */
export function relativeDayLong(key: string, today: string): string {
  const diff = daysBetween(today, key)
  const date = shortDate(key, Number(today.slice(0, 4)))
  if (diff === 0) return `Hoje, ${date}`
  if (diff === 1) return `Amanhã, ${date}`
  if (diff === -1) return `Ontem, ${date}`
  if (diff > 1 && diff < 7) return `${longWeekdays[weekdayOf(key)]}, ${date}`
  return date
}

/** "Segunda". */
export const weekdayName = (key: string): string => longWeekdays[weekdayOf(key)] as string

/** "seg". */
export const weekdayShort = (key: string): string =>
  (shortWeekdays[weekdayOf(key)] as string).toLocaleLowerCase('pt-BR')

const longMonth = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' })

/** "28 de dezembro" (ou "28 de dezembro de 2027", fora do ano de referência). */
export function dayAndMonth(key: string, referenceYear?: number): string {
  const year = Number(key.slice(0, 4))
  const text = `${Number(key.slice(8, 10))} de ${longMonth.format(new Date(`${key}T00:00:00Z`))}`
  return referenceYear !== undefined && year !== referenceYear ? `${text} de ${year}` : text
}

/** O dia por extenso: "Segunda, 28 de dezembro". */
export const fullDay = (key: string): string => `${weekdayName(key)}, ${dayAndMonth(key)}`

/** "hoje", "ontem", "há 12 dias", "há 3 meses". */
export function agoText(days: number): string {
  if (days <= 0) return 'hoje'
  if (days === 1) return 'ontem'
  if (days < 60) return `há ${days} dias`
  if (days < 365) return `há ${Math.floor(days / 30)} meses`
  const years = Math.floor(days / 365)
  return years === 1 ? 'há 1 ano' : `há ${years} anos`
}
