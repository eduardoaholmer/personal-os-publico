import { describe, expect, it } from 'vitest'

import { type CaptureWorkspace, parseCapture } from './parse-capture'

// Data base do plano: sábado, 19 dez 2026, America/Sao_Paulo.
const today = '2026-12-19'
const workspaces: CaptureWorkspace[] = [
  { id: 'pes', name: 'Pessoal' },
  { id: 'tra', name: 'Trabalho' },
  { id: 'prj', name: 'Projetos pessoais' },
  { id: 'est', name: 'Estudos' },
]
const parse = (text: string, ignore?: string[]) => parseCapture(text, { today, workspaces, ignore })

describe('parseCapture: casos do plano', () => {
  it('Revisar proposta da Sálvia amanhã 10h #trabalho !alta', () => {
    const r = parse('Revisar proposta da Sálvia amanhã 10h #trabalho !alta')
    expect(r.title).toBe('Revisar proposta da Sálvia')
    expect(r.workspace?.id).toBe('tra')
    expect(r.priority?.value).toBe('high')
    expect(r.day?.value).toBe('2026-12-20')
    expect(r.time?.value).toBe('10:00')
  })

  it('Treino de pernas seg 19h #pessoal', () => {
    const r = parse('Treino de pernas seg 19h #pessoal')
    expect(r.title).toBe('Treino de pernas')
    expect(r.workspace?.id).toBe('pes')
    expect(r.day?.value).toBe('2026-12-21')
    expect(r.time?.value).toBe('19:00')
    expect(r.priority).toBeUndefined()
  })

  it('Reunião 9:30 hoje', () => {
    const r = parse('Reunião 9:30 hoje')
    expect(r.title).toBe('Reunião')
    expect(r.day?.value).toBe('2026-12-19')
    expect(r.time?.value).toBe('09:30')
    expect(r.workspace).toBeUndefined()
  })

  it('Ler capítulo 3 sex', () => {
    const r = parse('Ler capítulo 3 sex')
    expect(r.title).toBe('Ler capítulo 3')
    expect(r.day?.value).toBe('2026-12-25')
    expect(r.time).toBeUndefined()
  })

  it('App que transforma prints em tarefas #projetos', () => {
    const r = parse('App que transforma prints em tarefas #projetos')
    expect(r.title).toBe('App que transforma prints em tarefas')
    expect(r.workspace?.id).toBe('prj')
    expect(r.day).toBeUndefined()
  })

  it('Comprar café #mercado', () => {
    const r = parse('Comprar café #mercado')
    expect(r.title).toBe('Comprar café #mercado')
    expect(r.workspace).toBeUndefined()
  })
})

describe('parseCapture: regras', () => {
  it('nome de dia é a próxima ocorrência contando hoje', () => {
    expect(parse('Feira sáb').day?.value).toBe('2026-12-19')
    expect(parse('Feira sab').day?.value).toBe('2026-12-19')
    expect(parse('Missa dom').day?.value).toBe('2026-12-20')
    expect(parse('Aula quarta').day?.value).toBe('2026-12-23')
    expect(parse('Aula sexta-feira').day?.value).toBe('2026-12-25')
    expect(parse('Ligar amanha').day?.value).toBe('2026-12-20')
  })

  it('hora só vale de 0 a 23 e minutos de 0 a 59', () => {
    expect(parse('Plantão 0h').time?.value).toBe('00:00')
    expect(parse('Plantão 23:59').time?.value).toBe('23:59')
    const late = parse('Plantão 24h')
    expect(late.time).toBeUndefined()
    expect(late.title).toBe('Plantão 24h')
    expect(parse('Plantão 10:75').time).toBeUndefined()
    expect(parse('Café 10h30').time?.value).toBe('10:30')
  })

  it('hora sem dia vale para hoje', () => {
    const r = parse('Ligar para o banco 15h')
    expect(r.day?.value).toBe('2026-12-19')
    expect(r.day?.implicit).toBe(true)
    expect(r.title).toBe('Ligar para o banco')
  })

  it('"às" antes da hora sai do título', () => {
    expect(parse('Dentista amanhã às 14h').title).toBe('Dentista')
  })

  it('prioridades e acentos', () => {
    expect(parse('X !média').priority?.value).toBe('medium')
    expect(parse('X !media').priority?.value).toBe('medium')
    expect(parse('X !BAIXA').priority?.value).toBe('low')
    expect(parse('X !urgente').priority).toBeUndefined()
  })

  it('espaço: nome inteiro, começo do nome ou de uma palavra, sem acento', () => {
    expect(parse('X #projetos-pessoais').workspace?.id).toBe('prj')
    expect(parse('X #tra').workspace?.id).toBe('tra')
    expect(parse('X #ESTUDOS').workspace?.id).toBe('est')
    expect(parse('X #pessoais').workspace?.id).toBe('prj')
    expect(parse('X #p').workspace).toBeUndefined()
  })

  it('palavra dentro de outra não é lida como dia', () => {
    const r = parse('Comprar sextante')
    expect(r.day).toBeUndefined()
    expect(r.title).toBe('Comprar sextante')
  })

  it('desfazer a leitura devolve a palavra ao título', () => {
    const r = parse('Ler capítulo 3 sex', ['day'])
    expect(r.day).toBeUndefined()
    expect(r.title).toBe('Ler capítulo 3 sex')
    const s = parse('Revisar amanhã 10h #trabalho', ['workspace', 'time'])
    expect(s.title).toBe('Revisar 10h #trabalho')
    expect(s.day?.value).toBe('2026-12-20')
  })

  it('título vazio quando só há marcações', () => {
    expect(parse('amanhã 10h #trabalho').title).toBe('')
  })
})

describe('parseCapture: evento', () => {
  const event = (text: string, ignore?: string[]) =>
    parseCapture(text, { today, workspaces, ignore, event: true })

  it.each([
    ['Dentista seg das 15h às 16h', 'Dentista', '2026-12-21', '15:00', '16:00'],
    ['Reunião amanhã 10h às 11h30', 'Reunião', '2026-12-20', '10:00', '11:30'],
    ['Reunião 10-11h amanhã', 'Reunião', '2026-12-20', '10:00', '11:00'],
    ['Aula 9:30 até 10:20 qua', 'Aula', '2026-12-23', '09:30', '10:20'],
    ['Festa sáb 22h às 2h', 'Festa', '2026-12-19', '22:00', '02:00'],
  ])('%s', (text, title, day, from, until) => {
    const r = event(text)
    expect([r.title, r.day?.value, r.time?.value, r.until?.value]).toEqual([title, day, from, until])
  })

  it('lê o dia do mês, na próxima vez que ele chega', () => {
    expect(event('Dentista 14/1 15h').day?.value).toBe('2027-01-14')
    expect(event('Almoço dia 24').day?.value).toBe('2026-12-24')
    expect(event('Almoço dia 5').day?.value).toBe('2027-01-05')
    expect(event('Viagem dia 31/12').day?.value).toBe('2026-12-31')
    expect(event('Dentista 14/1 15h').title).toBe('Dentista')
  })

  it('dia ou hora que não existe fica no título', () => {
    expect(event('Prova 31/2').day).toBeUndefined()
    expect(event('Prova 31/2').title).toBe('Prova 31/2')
    expect(event('Plantão 22h às 30h').until).toBeUndefined()
  })

  it('sem hora de fim, só o começo; com só a hora, vale hoje', () => {
    const r = event('Treino 19h')
    expect(r.time?.value).toBe('19:00')
    expect(r.until).toBeUndefined()
    expect(r.day).toMatchObject({ value: '2026-12-19', implicit: true })
  })

  it('tirar a hora devolve o trecho inteiro ao título', () => {
    const r = event('Dentista seg das 15h às 16h', ['time'])
    expect(r.time).toBeUndefined()
    expect(r.title).toBe('Dentista das 15h às 16h')
  })

  it('numa tarefa, 14/1 e "às 16h" continuam no título', () => {
    expect(parse('Fazer 1/2 receita').title).toBe('Fazer 1/2 receita')
    expect(parse('Ligar das 15h às 16h').until).toBeUndefined()
  })
})
