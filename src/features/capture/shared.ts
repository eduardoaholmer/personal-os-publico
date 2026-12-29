import { MAX_TITLE, readLink } from '@/features/library'

/**
 * O que outro app mandou pelo "Compartilhar", numa linha só. Cada app preenche os campos de um jeito:
 * o endereço pode vir em `url` ou no meio de `text`, e o título às vezes se repete no texto.
 */
export function sharedText(params: URLSearchParams): string {
  const [title, text, url] = ['title', 'text', 'url'].map((key) =>
    (params.get(key) ?? '').replace(/\s+/g, ' ').trim(),
  ) as [string, string, string]
  const all = [
    title && !text.includes(title) ? title : '',
    text,
    url && !`${title} ${text}`.includes(url) ? url : '',
  ]
    .filter(Boolean)
    .join(' ')
  const link = readLink(all)
  // Página com texto comprido junto: fica o título, que é o que a pessoa vai reconhecer.
  if (link) return `${(title && !readLink(title) ? title : link.rest).slice(0, MAX_TITLE)} ${link.url}`.trim()
  return all.slice(0, MAX_TITLE)
}
