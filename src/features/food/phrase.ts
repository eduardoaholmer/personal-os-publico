import { normalize } from '@/lib/parse-capture'

import { type Book, type Food, type Ingredient } from './types'
import { capital, words } from './words'

/**
 * Lê "estrogonofe de frango 250 g, arroz 6 colheres" ou "2 ovos e 1 pão francês": cada pedaço
 * vira um alimento com a quantidade. O que não der para entender fica sem peso, nunca com um
 * peso inventado.
 */
export type Reading = Ingredient & { options: Food[] }

const NUMBERS: Record<string, number> = {
  meia: 0.5,
  meio: 0.5,
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  duzia: 12,
  'meia duzia': 6,
}

/** Como se fala cada medida e os nomes dela na tabela, na ordem de preferência. */
const UNITS: Array<[spoken: string, units: string[]]> = [
  ['kg|quilos?|kilos?', ['kg']],
  ['g|gr|gramas?', ['g']],
  ['ml|mls', ['ml']],
  ['l|litros?', ['l']],
  ['colher(?:es)? de cha', ['colher de chá']],
  ['colher(?:es)? de cafe', ['colher de café']],
  ['colher(?:es)? de sobremesa', ['colher de sobremesa']],
  ['colher(?:es)? de (?:arroz|servir)', ['colher de servir']],
  ['colher(?:es)?(?: de sopa)?', ['colher de sopa']],
  ['conchas?', ['concha']],
  ['escumadeiras?', ['escumadeira']],
  ['xicaras? de cafe', ['xícara de café', 'xícara de chá']],
  ['xicaras?(?: de cha)?', ['xícara de chá', 'xícara de café']],
  ['copos? americanos?', ['copo americano']],
  ['copos? grandes?', ['copo grande']],
  ['copos? de requeijao', ['copo de requeijão']],
  ['copos?(?: medios?)?', ['copo médio', 'copo americano']],
  ['canecas?', ['caneca']],
  ['pratos? fundos?', ['prato fundo']],
  ['pratos?(?: rasos?)?', ['prato raso', 'prato fundo']],
  ['fatias?', ['fatia', 'rodela']],
  ['rodelas?', ['rodela', 'fatia']],
  ['pedacos?', ['pedaço', 'fatia']],
  ['files?', ['filé', 'bife']],
  ['bifes?', ['bife', 'filé']],
  ['gomos?', ['gomo']],
  ['folhas?', ['folha']],
  ['ramos?', ['ramo']],
  ['cachos?', ['cacho']],
  ['punhados?', ['punhado']],
  ['latas?', ['lata']],
  ['garrafas?', ['garrafa']],
  ['potes?', ['pote']],
  ['pacotes?', ['pacote']],
  ['caix(?:a|as|inha|inhas)', ['caixa']],
  ['saches?', ['sachê']],
  ['dentes?', ['dente']],
  ['macos?', ['maço']],
  ['pes?', ['pé']],
  ['pitadas?', ['pitada']],
  ['porc(?:ao|oes)', ['porção']],
  ['metades?', ['metade']],
  ['unidades? pequenas?', ['unidade pequena']],
  ['un|und|unidades?', ['unidade']],
]
/** Sem medida, "2 ovos" ou "1 bife" contam inteiros. */
const WHOLE = ['unidade', 'filé', 'bife', 'gomo', 'porção']

const AMOUNT = String.raw`(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?|meia duzia|${Object.keys(NUMBERS).join('|')})`
const UNIT = `(${UNITS.map(([spoken]) => spoken).join('|')})`
const END = '(?![a-z0-9])'
const BEFORE = new RegExp(`^${AMOUNT}(?:\\s*${UNIT}${END}|${END})(?:\\s+(?:de|do|da)(?=\\s))?\\s*`)
const AFTER = new RegExp(`\\s+\\(?${AMOUNT}(?:\\s*${UNIT})?\\)?$`)

function toNumber(text: string): number {
  if (text in NUMBERS) return NUMBERS[text] ?? 0
  const [top = '', bottom] = text.replace(/\s/g, '').replace(',', '.').split('/')
  return bottom ? Number(top) / Number(bottom) : Number(top)
}

const unitsOf = (spoken: string) =>
  UNITS.find(([pattern]) => new RegExp(`^(?:${pattern})$`).test(spoken))?.[1] ?? []

/** Peso de uma quantidade numa medida; nulo quando a tabela não conhece a medida. */
export function gramsOf(food: Food | null | undefined, qty: number | null, unit: string | null) {
  if (!qty || !unit) return null
  if (unit === 'g' || unit === 'ml') return qty
  const each = food?.units.find(([name]) => name === unit)?.[1]
  return each ? Math.round(each * qty * 10) / 10 : null
}

function measure(food: Food | null, qty: number, spoken: string | undefined) {
  if (!spoken) {
    const unit = WHOLE.find((u) => food?.units.some(([name]) => name === u))
    // "arroz 200": número grande sem medida é peso.
    if (qty >= 20 && (!unit || qty > 50)) return { qty, unit: 'g', grams: qty }
    return { qty, unit: unit ?? null, grams: gramsOf(food, qty, unit ?? null) }
  }
  const units = unitsOf(spoken)
  if (units[0] === 'kg') return { qty: qty * 1000, unit: 'g', grams: qty * 1000 }
  if (units[0] === 'l') return { qty: qty * 1000, unit: 'ml', grams: qty * 1000 }
  if (units[0] === 'g' || units[0] === 'ml') return { qty, unit: units[0], grams: qty }
  const unit = units.find((u) => food?.units.some(([name]) => name === u)) ?? units[0] ?? null
  return { qty, unit, grams: gramsOf(food, qty, unit) }
}

function readOne(chunk: string, book: Book): Reading | null {
  // Uma letra por posição: os trechos achados sem acento valem no texto original.
  const text = chunk
    .normalize('NFC')
    .replace(/\s+a gosto$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!/\p{L}/u.test(text)) return null
  const plain = normalize(text)
  let name = text
  let amount: string | undefined
  let spoken: string | undefined
  // "Baião de dois" é um nome, não uma quantidade.
  const whole = book.knows(text)
  const before = whole ? null : BEFORE.exec(plain)
  const after = whole || before ? null : AFTER.exec(plain)
  if (before) {
    ;[, amount, spoken] = before
    name = text.slice(before[0].length)
    // "1 xícara de café": o café é o alimento, não o tamanho da xícara.
    if (!name && spoken?.endsWith(' de cafe')) {
      name = 'café'
      spoken = 'xicara'
    } else if (!name) name = text
    if (/^pequen[oa]s? /.test(normalize(name))) {
      name = name.replace(/^\S+ /, '')
      spoken ??= 'unidade pequena'
    }
  } else if (after) {
    ;[, amount, spoken] = after
    name = text.slice(0, after.index)
  }
  if (amount && !spoken && / pequen[oa]s?$/.test(normalize(name))) {
    name = name.replace(/ \S+$/, '')
    spoken = 'unidade pequena'
  }
  name = name.trim()
  const { food, options } = book.match(name)
  const size = amount ? measure(food, toNumber(amount), spoken) : { qty: null, unit: null, grams: null }
  return { name: food?.name ?? capital(name), food: food?.id ?? null, ...size, options }
}

/** Só o que vai para o banco, nos limites dele. */
export const toIngredient = ({ name, food, qty, unit, grams }: Ingredient): Ingredient => ({
  name: name.slice(0, 80),
  food,
  qty,
  unit,
  grams: grams && grams <= 20_000 ? grams : null,
})

const nameOnly = (chunk: string) => normalize(chunk).replace(BEFORE, '').replace(AFTER, '').trim()

/** "arroz e feijão" são dois; "tapioca com manteiga" é um, porque a tabela conhece. */
function divide(chunk: string, book: Book, joints: RegExp[]): string[] {
  const [joint, ...others] = joints
  if (!joint || !joint.test(chunk)) return joint ? divide(chunk, book, others) : [chunk]
  if (words(nameOnly(chunk)).length && book.match(nameOnly(chunk)).food) return [chunk]
  const parts = chunk.split(joint)
  // "Com" só separa quando os dois lados são alimentos: "frango com molho da casa" fica inteiro.
  if (joint === joints.at(-1) && !parts.every((p) => book.match(nameOnly(p)).food)) return [chunk]
  return parts.flatMap((p) => divide(p, book, others))
}

export function readFoods(text: string, book: Book): Reading[] {
  return (
    text
      .replace(/(\d+)\s+e\s+mei[ao](?!\p{L})/giu, '$1,5')
      // Vírgula entre números é decimal.
      .split(/[;+\n]|,(?!\d)|(?<!\d),/)
      .flatMap((chunk) => divide(chunk, book, [/\s+e\s+/i, /\s+com\s+/i]))
      .map((chunk) => readOne(chunk, book))
      .filter((reading) => reading !== null)
  )
}

const FIXED = new Set([
  'de',
  'sopa',
  'chá',
  'sobremesa',
  'café',
  'servir',
  'requeijão',
  'cafezinho',
  'g',
  'ml',
])
export const plural = (unit: string) =>
  unit
    .split(' ')
    .map((w) =>
      FIXED.has(w) ? w : w.endsWith('r') ? `${w}es` : w.endsWith('ção') ? `${w.slice(0, -2)}ões` : `${w}s`,
    )
    .join(' ')

export const decimal = (value: number, digits = 1) =>
  value.toLocaleString('pt-BR', { maximumFractionDigits: digits })

/** "2 filés", "200 g", "½ unidade", "1,2 kg". Vazio quando não há quantidade. */
export function amountText({ qty, unit }: Pick<Ingredient, 'qty' | 'unit'>): string {
  if (!qty) return ''
  if (unit === 'g') return qty >= 1000 ? `${decimal(qty / 1000, 2)} kg` : `${decimal(qty)} g`
  if (unit === 'ml')
    return qty >= 1000 ? `${decimal(qty / 1000, 2)} litro${qty >= 2000 ? 's' : ''}` : `${decimal(qty)} ml`
  const number = qty === 0.5 ? '½' : decimal(qty, 2)
  return unit ? `${number} ${qty >= 2 ? plural(unit) : unit}` : number
}
