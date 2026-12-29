/** Texto para comparar: sem acento e em minúsculas. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

const SMALL = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'e', 'a', 'as', 'o', 'os', 'ao', 'em', 'para'])

function singular(word: string): string {
  if (word.length <= 3) return word
  if (/[oa]es$/.test(word)) return word.replace(/[oa]es$/, 'ao')
  if (/[aeo]is$/.test(word)) return word.replace(/is$/, 'l')
  if (/[rz]es$/.test(word)) return word.slice(0, -2)
  if (word.endsWith('ns')) return `${word.slice(0, -2)}m`
  return word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word
}

/** As palavras que importam, sem acento e no singular: "Filés de frango" vira "file", "frango". */
export const words = (text: string): string[] =>
  normalize(text)
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !SMALL.has(word))
    .map(singular)

export const stem = (text: string) => words(text).join(' ')
