import { describe, expect, it } from 'vitest'

import {
  cleanUrl,
  domainOf,
  mediumOf,
  monogram,
  readLink,
  sameLink,
  startsWithLink,
  titleFromUrl,
} from './web-links'

describe('cleanUrl', () => {
  it('completa o https e tira o que os sites põem para rastrear', () => {
    expect(cleanUrl('exemplo.com/artigo?utm_source=x&pagina=2&fbclid=9')).toBe(
      'https://exemplo.com/artigo?pagina=2',
    )
  })
  it('só aceita endereços da web', () => {
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,oi',
      'file:///etc/hosts',
      'localhost',
      'oi',
      '',
    ])
      expect(cleanUrl(bad), bad).toBeNull()
  })
  it('não guarda usuário e senha', () => {
    expect(cleanUrl('https://ana:segredo@exemplo.com/a')).toBe('https://exemplo.com/a')
  })
  it('recusa o que o banco não aceita', () => {
    expect(cleanUrl(`https://exemplo.com/${'a'.repeat(2000)}`)).toBeNull()
  })
})

describe('titleFromUrl', () => {
  it.each([
    ['https://exemplo.com/blog/2026/12/como-ler-melhor-123456.html', 'Como ler melhor'],
    ['https://exemplo.com/caf%C3%A9-da-manh%C3%A3', 'Café da manhã'],
    ['https://www.exemplo.com/watch?v=abc123', 'exemplo.com'],
    ['https://exemplo.com/', 'exemplo.com'],
    ['https://exemplo.com/guia_de_tipografia/', 'Guia de tipografia'],
    ['https://exemplo.com/100%-dos-casos', '100% dos casos'],
  ])('%s', (url, title) => expect(titleFromUrl(url)).toBe(title))
})

describe('readLink', () => {
  it('o que vem junto do endereço é o nome', () => {
    expect(readLink('Como ler melhor: https://exemplo.com/x.')).toMatchObject({
      url: 'https://exemplo.com/x',
      title: 'Como ler melhor',
    })
    expect(readLink('Um texto (https://exemplo.com/x)')).toMatchObject({
      url: 'https://exemplo.com/x',
      title: 'Um texto',
    })
  })
  it('parêntese que faz parte do endereço fica', () => {
    expect(readLink('https://exemplo.com/Livro_(filme)')?.url).toBe('https://exemplo.com/Livro_(filme)')
  })
  it('sem https só vale quando já se sabe que é link', () => {
    expect(readLink('exemplo.com/guia')).toBeNull()
    expect(readLink('exemplo.com/guia', true)?.url).toBe('https://exemplo.com/guia')
    expect(readLink('uma frase sem endereço', true)).toBeNull()
  })
  it('texto que começa pelo endereço', () => {
    expect(startsWithLink(' https://exemplo.com/a #Estudos')).toBe(true)
    expect(startsWithLink('Revisar https://exemplo.com/a')).toBe(false)
    expect(startsWithLink('https://')).toBe(false)
  })
})

it('reconhece o mesmo lugar escrito de outro jeito', () => {
  expect(sameLink('http://www.exemplo.com/a/', 'https://exemplo.com/a')).toBe(true)
  expect(sameLink('https://exemplo.com/a?b=1', 'https://exemplo.com/a?b=2')).toBe(false)
  expect(domainOf('https://www.exemplo.com/a')).toBe('exemplo.com')
})

it.each([
  ['Google Agenda', 'GA'],
  ['Nubank', 'Nu'],
  ['Portal do aluno', 'PA'],
  ['exemplo.com', 'EC'],
  ['E-mail', 'EM'],
  ['X', 'X'],
  ['', '?'],
])('monograma de "%s"', (title, letters) => expect(monogram(title)).toBe(letters))

it('o tipo sai do endereço: vídeo, áudio ou texto', () => {
  expect(mediumOf('https://www.youtube.com/watch?v=abc')).toBe('watch')
  expect(mediumOf('https://youtu.be/abc')).toBe('watch')
  expect(mediumOf('https://player.vimeo.com/video/1')).toBe('watch')
  expect(mediumOf('https://open.spotify.com/episode/1')).toBe('listen')
  expect(mediumOf('https://podcasts.apple.com/br/podcast/1')).toBe('listen')
  // A música do YouTube é para ouvir, mesmo sendo do YouTube.
  expect(mediumOf('https://music.youtube.com/watch?v=abc')).toBe('listen')
  expect(mediumOf('https://exemplo.com/youtube.com')).toBe('read')
  expect(mediumOf('https://naoeyoutube.com/a')).toBe('read')
})
