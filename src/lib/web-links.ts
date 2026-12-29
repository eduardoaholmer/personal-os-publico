/** Endereço e nome a partir de um texto colado. Nada é buscado na internet: só se lê o próprio endereço. */

export const MAX_URL = 2000
export const MAX_TITLE = 300

const WITH_SCHEME = /(?:https?:\/\/|www\.)[^\s<>"'`]+/i
/** "exemplo.com/artigo": só vale quando já se sabe que é um link. */
const BARE = /(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#][^\s<>"'`]*)?/i
/** O que os sites acrescentam para saber de onde a pessoa veio. */
const TRACKERS = /^(utm_\w+|fbclid|gclid|dclid|msclkid|igshid|igsh|mc_cid|mc_eid|_hsenc|_hsmi|yclid|twclid)$/i

/** O endereço limpo e completo, ou nada se não for da web. */
export function cleanUrl(text: string): string | null {
  const raw = text.trim()
  if (!raw || /\s/.test(raw)) return null
  let url: URL
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[\w.-]+:\d/.test(raw) ? raw : `https://${raw}`)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (!url.hostname.includes('.')) return null
  // Usuário e senha no endereço não são guardados.
  url.username = ''
  url.password = ''
  for (const key of [...url.searchParams.keys()]) if (TRACKERS.test(key)) url.searchParams.delete(key)
  const clean = url.toString()
  return clean.length <= MAX_URL ? clean : null
}

/** "exemplo.com", sem o www. */
export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/** Ler, ver ou ouvir. */
export type LinkMedium = 'read' | 'watch' | 'listen'

const WATCH = /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|twitch\.tv|netflix\.com)$/
const LISTEN =
  /(^|\.)(spotify\.com|soundcloud\.com|podcasts\.apple\.com|music\.apple\.com|deezer\.com|music\.youtube\.com)$/

/** O tipo que o endereço conta. O que não é de vídeo nem de áudio é para ler. */
export function mediumOf(url: string): LinkMedium {
  const site = domainOf(url).toLowerCase()
  return LISTEN.test(site) ? 'listen' : WATCH.test(site) ? 'watch' : 'read'
}

/** O mesmo lugar, escrito de outro jeito: com ou sem www, https e barra no fim. */
const place = (url: string) =>
  url
    .replace(/^https?:\/\/(www\.)?/i, '')
    .replace(/#.*$/, '')
    .replace(/\/(?=\?|$)/, '')
export const sameLink = (a: string, b: string) => place(a) === place(b)

const isCode = (word: string) =>
  /^\d+$/.test(word) ||
  /^[0-9a-f-]{8,}$/i.test(word) ||
  (/\d/.test(word) && /[a-z]/i.test(word) && word.length > 7)

/** "/blog/como-ler-melhor-123456.html" vira "Como ler melhor". Sem nada que se leia, o domínio. */
export function titleFromUrl(url: string): string {
  const parsed = new URL(url)
  for (const part of parsed.pathname.split('/').reverse()) {
    let text = part
    try {
      text = decodeURIComponent(part)
    } catch {
      // Endereço com % solto: fica como veio.
    }
    const words = text
      .replace(/\.(html?|php|aspx?|pdf)$/i, '')
      .split(/[-_+\s]+/)
      .filter(Boolean)
    while (words.length && isCode(words.at(-1) as string)) words.pop()
    // Uma palavra só costuma ser seção ou código ("blog", "watch"), não o nome do texto.
    if (words.length < 2) continue
    const title = words.join(' ')
    return `${title.charAt(0).toLocaleUpperCase('pt-BR')}${title.slice(1)}`.slice(0, MAX_TITLE)
  }
  return domainOf(url)
}

export type ReadLink = { url: string; title: string; rest: string }

/**
 * Acha o endereço no texto. O que vem junto é o nome ("Como ler melhor https://…"); sem nada junto,
 * o nome sai do endereço. `loose` aceita também "exemplo.com", sem https.
 */
export function readLink(text: string, loose = false): ReadLink | null {
  const found = WITH_SCHEME.exec(text) ?? (loose ? BARE.exec(text) : null)
  if (!found) return null
  // Pontuação da frase não é do endereço; parêntese só fica se abriu dentro dele.
  let raw = found[0].replace(/[.,;:!?…]+$/, '')
  while (raw.endsWith(')') && !raw.includes('(')) raw = raw.slice(0, -1)
  const url = cleanUrl(raw)
  if (!url) return null
  const rest = `${text.slice(0, found.index)} ${text.slice(found.index + found[0].length)}`
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—|:·.,;()]+|[\s\-–—|:·,;()]+$/g, '')
  return { url, rest, title: rest.slice(0, MAX_TITLE) || titleFromUrl(url) }
}

/** O texto começa por um endereço: quem colou quer guardar o link. */
export const startsWithLink = (text: string) =>
  /^(https?:\/\/|www\.)\S/i.test(text.trim()) && Boolean(readLink(text))

/** A letra da tecla: "Google Agenda" é GA, "Nubank" é Nu. */
export function monogram(title: string): string {
  const words = title.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const strong = words.filter((word) => !/^(d[aeo]s?|[aeo]|the)$/.test(word))
  const [first = '?', second] = strong.length ? strong : words
  const upper = (text: string) => text.charAt(0).toLocaleUpperCase('pt-BR')
  return upper(first) + (second ? upper(second) : first.slice(1, 2).toLocaleLowerCase('pt-BR'))
}
