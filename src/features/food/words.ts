export { stem, words } from '@/lib/text'

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** "a, b e c". */
export const listText = (items: string[]) =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`

/** "Estrogonofe de frango e arroz": o nome de uma refeição pelos alimentos dela. */
export const itemNames = (items: Array<{ name: string }>) =>
  capital(listText(items.map((i) => i.name.charAt(0).toLowerCase() + i.name.slice(1))))
