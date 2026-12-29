/** Desenhos que o app faz sozinho: tudo sai do id, e por isso é igual em qualquer aparelho. */

/** Um número fixo por id. */
export function seedOf(id: string): number {
  let sum = 2166136261
  for (const char of id) sum = Math.imul(sum ^ char.charCodeAt(0), 16777619)
  return sum >>> 0
}
/** Sorteio que se repete: o mesmo começo dá a mesma sequência. */
export function drawsFrom(seed: number): () => number {
  let state = seed | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mix = Math.imul(state ^ (state >>> 15), 1 | state)
    mix = (mix + Math.imul(mix ^ (mix >>> 7), 61 | mix)) ^ mix
    return ((mix ^ (mix >>> 14)) >>> 0) / 4294967296
  }
}
