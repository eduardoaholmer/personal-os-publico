import { type Beginning } from './hooks'
import { dayIn, dayNumber, monthOf } from './months'
import { type PhraseContext, readPhrase } from './phrase'

/** Sem dia escrito, a conta fica no 10: a tela mostra, e dá para mudar. */
const USUAL_DAY = 10

/** "aluguel 2100 dia 5, internet 119,90 dia 10": uma conta por trecho. A vírgula dos centavos não separa. */
export function readBills(text: string, context: PhraseContext): Beginning[] {
  return text
    .split(/[;\n]|,(?!\d)/)
    .map((part) => ({ part, phrase: readPhrase(part, context) }))
    .flatMap(({ part, phrase }) =>
      phrase.cents
        ? {
            kind: 'out' as const,
            name: phrase.description || 'Conta',
            cents: phrase.cents,
            day: dayIn(monthOf(context.today), dayOf(part, phrase)),
          }
        : [],
    )
}

/** O que entra. Sem dia, conta desde o começo do mês. */
export function readIncome(text: string, context: PhraseContext): Beginning | null {
  const phrase = readPhrase(`+ ${text}`, context)
  if (!phrase.cents) return null
  const said = saysDay(text) || phrase.monthly?.asked
  return {
    kind: 'in',
    name: phrase.description === 'Entrada' || !phrase.description ? 'Renda' : phrase.description,
    cents: phrase.cents,
    day: dayIn(monthOf(context.today), said ? dayOf(text, phrase) : 1),
  }
}

const saysDay = (text: string) => /\bdia\s+\d|\bhoje\b|\d\/\d/i.test(text)

function dayOf(text: string, { monthly, day }: ReturnType<typeof readPhrase>) {
  if (monthly?.asked) return monthly.day
  return saysDay(text) ? dayNumber(day) : USUAL_DAY
}
