import { type LinkMedium } from '@/lib/web-links'

/** Os três tipos, com as palavras de cada um. */
export const MEDIA: Record<LinkMedium, { name: string; to: string; act: string; done: string }> = {
  read: { name: 'Ler', to: 'para ler', act: 'Já li', done: 'Lido' },
  watch: { name: 'Ver', to: 'para ver', act: 'Já vi', done: 'Visto' },
  listen: { name: 'Ouvir', to: 'para ouvir', act: 'Já ouvi', done: 'Ouvido' },
}

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]
/** "2026-09" é "setembro"; de outro ano, "setembro de 2025". */
export function monthName(month: string, today: string): string {
  const name = MONTHS[Number(month.slice(5)) - 1] as string
  return month.slice(0, 4) === today.slice(0, 4) ? name : `${name} de ${month.slice(0, 4)}`
}

/** O título na lombada: corta entre palavras. */
export const spineText = (title: string) =>
  title.length < 37 ? title : `${title.slice(0, 35).replace(/\s+\S*$/, '')}…`
