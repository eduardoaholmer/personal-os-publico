import { addDays } from '@/lib/dates'
import { normalize } from '@/lib/parse-capture'

import { type Category, type Entry } from './types'

/** Reconhecer o mesmo lugar em textos diferentes do extrato, e adivinhar a categoria de um novo. */

/** Prefixos de banco que não dizem onde foi. */
const NOISE =
  /^(?:compra (?:no |de )?(?:debito|credito|cartao)|cartao(?: de)? (?:debito|credito)|debito visa electron|compra|pagamento efetuado|pgto|pag|pix qrs?|pix qr code|int pag tit|sispag|rshop|mp|ifd|pg|pagseguro|mercadopago|ec)\s+/

/** "IFD*PADARIA BOM PAO 0123 12/12" e "Padaria Bom Pão" viram a mesma chave. */
export function merchantKey(description: string): string {
  let key = normalize(description)
    .replace(/\d+/g, ' ')
    .replace(/[^a-z\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  for (let next = key.replace(NOISE, ''); next !== key; next = key.replace(NOISE, '')) key = next
  return key
}

/** Palavras que dizem a categoria. A chave é o ícone, que não muda quando a pessoa troca o nome. */
const HINTS: Record<string, RegExp> = {
  mercado:
    /\b(?:super\s?mercados?|mercad(?:o|inho)|hiper\w*|atacad\w+|hortifruti|sacolao|acougue|quitanda|carrefour|assai|pao de acucar|zaffari|condor|angeloni)\b/,
  restaurantes:
    /\b(?:restaurante\w*|lanch\w+|almoco|jantar|cafe\w*|pizza\w*|hamburg\w+|burger\w*|padaria|panificadora|sorvet\w+|bar|ifood|rappi|sushi|churrasc\w+|mc ?donald\w*|starbucks|cantina|bistro)\b/,
  transporte:
    /\b(?:uber|99 ?(?:app|pop|taxi)|taxi|onibus|metro|trem|posto|combustivel|gasolina|etanol|estacionamento|pedagio|sem parar|veloe|ipva|shell|ipiranga|passagem|bilhete unico|buser)\b/,
  casa: /\b(?:aluguel|condominio|energia|luz|agua|gas|internet|moveis|leroy|faxina|diarista|iptu|tok ?stok|limpeza)\b/,
  saude:
    /\b(?:farmac\w+|drog\w+|remedio\w*|medic\w+|dentista|consulta|exame\w*|laboratorio|hospital|clinica|academia|psicolog\w+|terapia|smart ?fit|panvel|otica)\b/,
  compras:
    /\b(?:amazon|mercado ?livre|magalu|magazine|shopee|shein|aliexpress|roupa\w*|tenis|sapato\w*|calcados|renner|riachuelo|zara|livraria|livro\w*|presente\w*|shopping|loja\w*)\b/,
  lazer:
    /\b(?:cinema|cinemark|show|teatro|netflix|spotify|disney|hbo|prime video|youtube|steam|playstation|xbox|jogo\w*|ingresso\w*|viagem|hotel|airbnb|festa|bar)\b/,
}

export function guessCategory(description: string, categories: Category[]): Category | null {
  // Os números ficam: "99 app" é um lugar.
  const text = normalize(description).replace(/[^a-z0-9\s]+/g, ' ')
  // "Mercado Livre" é compra, não mercado.
  const order = ['compras', 'restaurantes', 'transporte', 'casa', 'saude', 'lazer', 'mercado']
  for (const icon of order) {
    if (!HINTS[icon]?.test(text)) continue
    const category = categories.find((c) => c.icon === icon)
    if (category) return category
  }
  return null
}

/** "Você lança sempre": os gastos que mais se repetem em 90 dias, com o último valor. */
export function habitual(entries: Entry[], today: string, count = 3): Entry[] {
  const since = addDays(today, -90)
  const groups = new Map<string, Entry[]>()
  for (const e of entries) {
    if (e.deleted_at || e.kind !== 'out' || e.bill_id || e.installment || e.day < since) continue
    const key = merchantKey(e.description)
    if (key) groups.set(key, [...(groups.get(key) ?? []), e])
  }
  return [...groups.values()]
    .filter((list) => list.length > 1)
    .sort((a, b) => b.length - a.length)
    .slice(0, count)
    .map((list) => list.reduce((last, e) => (e.day > last.day ? e : last)))
}
