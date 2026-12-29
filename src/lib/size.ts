const shortNumber = (n: number) =>
  n.toLocaleString('pt-BR', { maximumFractionDigits: n < 10 ? 1 : 0, useGrouping: false })

/** "340 KB", "2,4 MB", "43 MB", "1 GB". */
export function sizeText(bytes: number): string {
  if (bytes >= 999_500_000) return `${shortNumber(bytes / 1e9)} GB`
  if (bytes >= 999_500) return `${shortNumber(bytes / 1e6)} MB`
  return `${Math.max(1, Math.round(bytes / 1000))} KB`
}
