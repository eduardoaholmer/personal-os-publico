/** "1.234,5" ou "12,5 g". Vazio e texto dão nulo; zero vale. */
export function toNumber(text: string): number | null {
  const clean = text.replace(/\s*(?:kcal|g|ml)\s*$/i, '').trim()
  if (!/^\d[\d.]*(?:,\d+)?$/.test(clean)) return null
  return Number(clean.replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.'))
}

/** A quantidade de um ingrediente: "2", "1,5" ou "1/2". */
export function toQuantity(text: string): number | null {
  const [top = '', bottom] = text.replace(/\./g, '').replace(',', '.').split('/')
  const number = bottom ? Number(top) / Number(bottom) : Number(top)
  return top.trim() && Number.isFinite(number) && number > 0 && number < 10_000 ? number : null
}
