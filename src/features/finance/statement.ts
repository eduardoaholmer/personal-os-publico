import { normalize } from '@/lib/parse-capture'

import { toCents } from './money'

/**
 * Lê um extrato (OFX ou CSV) no próprio aparelho. O arquivo não é guardado nem enviado: daqui
 * saem só dia, valor e descrição, já sem CPF, agência e conta de outras pessoas.
 *
 * O CSV muda de banco para banco e nenhum publica o formato: as colunas são achadas pelo nome
 * e, sem cabeçalho, pelo conteúdo. A pessoa sempre confere antes de importar.
 */
export type StatementLine = {
  day: string
  /** Positivo entrou, negativo saiu (depois de `orient`). */
  cents: number
  description: string
  installment: number | null
  installments: number | null
  /** Só do banco (`bank.ts`): o id que ele dá ao lançamento. */
  ref?: string | null
  /** Só do banco: o mês da fatura, quando ela já fechou. */
  invoice?: string | null
}

export type Statement = {
  /** `live`: veio do banco pela internet, já com o sentido certo. */
  format: 'ofx' | 'csv' | 'live'
  /** O que o arquivo diz ser. Nulo quando não dá para saber. */
  kind: 'bank' | 'card' | null
  bank: string | null
  lines: StatementLine[]
}

export class StatementError extends Error {}

/** Banco antigo manda em Windows-1252; os novos, em UTF-8. */
export function decode(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

export function readStatement(text: string, today: string): Statement {
  const clean = text.replace(/^\uFEFF/, '')
  const statement = /<OFX>|OFXHEADER/i.test(clean) ? readOfx(clean) : readCsv(clean, today)
  if (!statement.lines.length)
    throw new StatementError(
      'Nenhum lançamento neste arquivo. Exporte o extrato em OFX ou CSV e tente de novo.',
    )
  return statement
}

// OFX --------------------------------------------------------------------------------

/** Pelo código do Banco Central, sem zeros à esquerda. */
export const BANKS: Record<string, string> = {
  '1': 'Banco do Brasil',
  '33': 'Santander',
  '77': 'Inter',
  '104': 'Caixa',
  '237': 'Bradesco',
  '260': 'Nubank',
  '336': 'C6',
  '341': 'Itaú',
}
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const unescape = (text: string) =>
  text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&(\w+);/g, (all, name: string) => ENTITIES[name.toLowerCase()] ?? all)

function readOfx(text: string): Statement {
  // Vale para as duas formas: SGML (sem fechar a etiqueta) e XML.
  const field = (block: string, tag: string) => {
    const value = new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i').exec(block)?.[1]
    return value ? unescape(value).trim() : ''
  }
  const lines: StatementLine[] = []
  for (const block of text.split(/<STMTTRN>/i).slice(1)) {
    const [, y, m, d] = /^(\d{4})(\d{2})(\d{2})/.exec(field(block, 'DTPOSTED')) ?? []
    const amount = toCents(field(block, 'TRNAMT'))
    if (!y || !m || !d || !amount) continue
    const debit = /^(?:debit|payment|check|fee|srvchg)$/i.test(field(block, 'TRNTYPE'))
    const line = makeLine(`${y}-${m}-${d}`, amount, field(block, 'MEMO') || field(block, 'NAME'))
    if (line) lines.push({ ...line, cents: debit ? -Math.abs(line.cents) : line.cents })
  }
  const code = field(text, 'BANKID') || field(text, 'FID')
  const org = field(text, 'ORG')
  return {
    format: 'ofx',
    kind: /<CCSTMTRS>|<CREDITCARDMSGSRSV1>/i.test(text) ? 'card' : 'bank',
    bank:
      BANKS[String(Number(code))] ??
      Object.values(BANKS).find((b) => normalize(org).includes(normalize(b))) ??
      null,
    lines,
  }
}

// CSV --------------------------------------------------------------------------------

function splitRows(text: string): string[][] {
  const sample = text.split('\n', 40).filter((l) => l.trim())
  // Ponto e vírgula primeiro: em arquivo brasileiro a vírgula está dentro dos valores.
  const separator =
    [';', '\t'].find((c) => sample.filter((l) => l.split(c).length > 2).length * 2 >= sample.length) ?? ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = false
    } else if (c === '"') quoted = true
    else if (c === separator || c === '\n') {
      row.push(cell.trim())
      cell = ''
      if (c === '\n') {
        rows.push(row)
        row = []
      }
    } else if (c !== '\r') cell += c
  }
  row.push(cell.trim())
  rows.push(row)
  return rows.filter((r) => r.some(Boolean))
}

export function toDay(text: string, today: string): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text)
  const br = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?(?=\D|$)/.exec(text)
  const [y, m, d] = iso
    ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    : br
      ? [br[3] ? Number(br[3].padStart(4, '20')) : Number(today.slice(0, 4)), Number(br[2]), Number(br[1])]
      : [0, 0, 0]
  const date = new Date(Date.UTC(y, m - 1, d))
  if (!y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  const key = date.toISOString().slice(0, 10)
  // Sem ano no arquivo, um dia que ainda não chegou é do ano passado.
  return br && !br[3] && key > today ? `${y - 1}${key.slice(4)}` : key
}

type Columns = { date: number; text: number; amount: number; debit: number; credit: number }

function findColumns(header: string[]): Columns | null {
  const names = header.map((name) => normalize(name).replace(/\s+/g, ' '))
  const at = (pattern: RegExp) => names.findIndex((name) => pattern.test(name))
  const columns = {
    date: at(/^(?:data|date|dt)\b/),
    amount: at(/^(?:valor|amount|quantia|montante)\b/),
    debit: at(/^(?:debitos?|saidas?)\b/),
    credit: at(/^(?:creditos?|entradas?)\b/),
    text: -1,
  }
  for (const pattern of [
    /^(?:descricao|description|title|titulo|estabelecimento)\b/,
    /^(?:lancamentos?|historico|memo)\b/,
  ])
    if (columns.text < 0) columns.text = at(pattern)
  const money = columns.amount >= 0 || (columns.debit >= 0 && columns.credit >= 0)
  return columns.date >= 0 && columns.text >= 0 && money ? columns : null
}

/** Sem cabeçalho (o Itaú faz assim): a data, o primeiro valor depois dela e o texto mais longo. */
function guessColumns(rows: string[][], today: string): Columns | null {
  const sample = rows.slice(0, 40)
  const width = Math.max(...sample.map((r) => r.length))
  const share = (i: number, test: (cell: string) => boolean) =>
    sample.filter((r) => test(r[i] ?? '')).length / sample.length
  const all = Array.from({ length: width }, (_, i) => i)
  const date = all.find((i) => share(i, (c) => toDay(c, today) !== null) > 0.6)
  const amount = all.find(
    (i) => i !== date && share(i, (c) => toDay(c, today) === null && toCents(c) !== null) > 0.6,
  )
  if (date === undefined || amount === undefined) return null
  const length = (i: number) => sample.reduce((total, r) => total + (r[i] ?? '').length, 0)
  const text = all.filter((i) => i !== date && i !== amount && share(i, (c) => /\p{L}/u.test(c)) > 0.5)
  if (!text.length) return null
  return { date, amount, debit: -1, credit: -1, text: text.reduce((a, b) => (length(b) > length(a) ? b : a)) }
}

function readCsv(text: string, today: string): Statement {
  const rows = splitRows(text)
  const start = rows.slice(0, 30).findIndex((row) => findColumns(row))
  const header = start >= 0 ? (rows[start] ?? []) : []
  const columns = findColumns(header) ?? guessColumns(rows, today)
  if (!columns)
    throw new StatementError(
      'Não reconheci as colunas deste arquivo. Se o banco oferecer, exporte em OFX: é o formato mais seguro.',
    )
  const lines = rows.slice(start + 1).flatMap((row) => {
    const day = toDay(row[columns.date] ?? '', today)
    const cell = (i: number) => (i >= 0 ? (toCents(row[i] ?? '') ?? 0) : 0)
    const cents = cell(columns.amount) || Math.abs(cell(columns.credit)) - Math.abs(cell(columns.debit))
    const line = day && cents ? makeLine(day, cents, row[columns.text] ?? '') : null
    return line ? [line] : []
  })
  const names = normalize(header.join(' '))
  const kind = /\btitle\b|estabelecimento|parcela|\bcartao\b/.test(names)
    ? 'card'
    : /identificador|saldo|historico|docto|documento|ag\./.test(names)
      ? 'bank'
      : null
  return { format: 'csv', kind, bank: null, lines }
}

// Descrição ----------------------------------------------------------------------------

/** Saldo do dia vem misturado aos lançamentos em alguns bancos. */
const BALANCE = /^(?:saldo|sdo|s a l d o)\b/

function makeLine(day: string, cents: number, raw: string): StatementLine | null {
  const text = raw.replace(/\s+/g, ' ').trim()
  if (BALANCE.test(normalize(text))) return null
  return {
    day,
    cents,
    description: tidy(text) || (cents < 0 ? 'Saída' : 'Entrada'),
    installment: null,
    installments: null,
  }
}

/**
 * Tira o que identifica outras pessoas (CPF, CNPJ, agência e conta) e o texto padrão do banco:
 * "Transferência enviada pelo Pix - ANA SILVA - •••.123.456-•• - BANCO X Agência: 1 Conta: 2"
 * vira "Pix para ANA SILVA".
 */
export function tidy(text: string): string {
  const pix = /^transfer[eê]ncia (enviada|recebida)(?: pelo pix)?(?:\s*-\s*|\s+)([^-]+)/i.exec(text)
  if (pix?.[2]) return clip(`Pix ${/enviada/i.test(pix[1] ?? '') ? 'para' : 'de'} ${stripIds(pix[2])}`)
  return clip(stripIds(text.replace(/^compra no (?:d[eé]bito|cr[eé]dito)\s*(?:via nupay\s*)?-\s*/i, '')))
}
const stripIds = (text: string) =>
  text
    .replace(/[\d•*.]{2,4}\.?[\d•*]{3}\.[\d•*]{3}(?:\/\d{4})?-[\d•*]{2}/g, ' ')
    .replace(/\b(?:ag[eê]ncia|ag|conta|cc|c\/c)\s*[:.]\s*[\d-]+/gi, ' ')
    .replace(/\b\d{11,14}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s-]+|[\s-]+$/g, '')
const clip = (text: string) => text.slice(0, 200).trim()

/** "LOJA X Parcela 2/3" ou "LOJA X 02/03": só em cartão, onde o fim em fração é parcela. */
export function installmentOf(line: StatementLine): StatementLine {
  const m =
    /[\s-]*\bparc(?:ela)?\.?\s*(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\s*$/i.exec(line.description) ??
    /[\s-]+\(?(\d{1,2})\/(\d{1,2})\)?\s*$/.exec(line.description)
  const [n, total] = [Number(m?.[1]), Number(m?.[2])]
  if (!m || !(total >= 2 && total <= 48 && n >= 1 && n <= total)) return line
  const description = line.description.slice(0, m.index).trim() || line.description
  return { ...line, description, installment: n, installments: total }
}

/**
 * Acerta o sentido dos valores. Na fatura, a maioria é compra: quando ela vem positiva (como no
 * CSV do Nubank), tudo se inverte e sobra positivo só o que voltou, como estorno e pagamento.
 */
export function orient(statement: Statement, kind: 'bank' | 'card'): StatementLine[] {
  if (kind === 'bank' || statement.format === 'live') return statement.lines
  const positive = statement.lines.filter((l) => l.cents > 0).length
  const flip = positive * 2 > statement.lines.length
  return statement.lines.map((l) => installmentOf(flip ? { ...l, cents: -l.cents } : l))
}
