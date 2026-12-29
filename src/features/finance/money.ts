/** Valores andam em centavos inteiros; vírgula e ponto só existem na tela e no texto digitado. */

const FULL = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const ROUND = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })

/** "1.234,56", sem sinal. */
export const plain = (cents: number) => FULL.format(Math.abs(cents) / 100)
/** "1.235", sem sinal: para frases, onde centavo atrapalha. */
export const round = (cents: number) => ROUND.format(Math.abs(cents) / 100)

/** O que dá para gastar nunca arredonda para cima. */
export const wholeDown = (cents: number) => Math.floor(cents / 100) * 100

/**
 * "1.234,56", "1234,5", "1234.56", "1.200" ou "- 82,40" em centavos, com sinal.
 * O último separador só é decimal quando tem 1 ou 2 algarismos depois.
 */
export function toCents(text: string): number | null {
  const clean = text.replace(/r\$/i, '').replace(/\s|\u00a0/g, '')
  const match = /^([+\-−–]?)(\d[\d.,]*)([+\-−–]?)$/.exec(clean)
  if (!match?.[2]) return null
  const digits = match[2]
  const decimal = /[.,](\d{1,2})$/.exec(digits)
  const whole = (decimal ? digits.slice(0, decimal.index) : digits).replace(/[.,]/g, '')
  const cents = Number(whole || '0') * 100 + Number((decimal?.[1] ?? '').padEnd(2, '0'))
  if (!Number.isSafeInteger(cents)) return null
  return /[-−–]/.test((match[1] ?? '') + (match[3] ?? '')) ? -cents : cents
}
