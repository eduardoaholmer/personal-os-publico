import { expect, it } from 'vitest'

import { sharedText } from './shared'

const from = (fields: Record<string, string>) => sharedText(new URLSearchParams(fields))

it('junta o que cada app manda, sem repetir', () => {
  const url = 'https://exemplo.com/x'
  expect(from({ title: 'Como ler melhor', url })).toBe(`Como ler melhor ${url}`)
  expect(from({ text: url })).toBe(url)
  expect(from({ title: 'Como ler melhor', text: `Como ler melhor\n${url}` })).toBe(`Como ler melhor ${url}`)
  expect(from({ title: 'Como ler', text: `Um trecho bem comprido do texto ${url}` })).toBe(`Como ler ${url}`)
  expect(from({ title: url, url })).toBe(url)
})

it('sem endereço, vai o texto, no tamanho que cabe', () => {
  expect(from({ text: 'uma frase solta' })).toBe('uma frase solta')
  expect(from({ text: 'a'.repeat(900) })).toHaveLength(300)
  expect(from({})).toBe('')
})
