/** "Ana Souza" → "AS"; sem nome, a primeira letra do e-mail. */
export function initialsFor(name: string | null | undefined, email: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length > 0) {
    const first = words[0]?.charAt(0) ?? ''
    const last = words.length > 1 ? (words[words.length - 1]?.charAt(0) ?? '') : ''
    return (first + last).toLocaleUpperCase('pt-BR')
  }
  return (email?.trim().charAt(0) || '?').toLocaleUpperCase('pt-BR')
}
