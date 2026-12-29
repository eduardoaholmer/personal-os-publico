import { describe, expect, it } from 'vitest'

import { merchantKey } from './merchants'
import { decode, orient, readStatement, StatementError, tidy, toDay } from './statement'

const TODAY = '2026-12-22'
const read = (text: string) => readStatement(text, TODAY)
const short = (text: string, kind: 'bank' | 'card' = 'bank') =>
  orient(read(text), kind).map((l) => [l.day, l.cents, l.description])

/* Arquivos inventados, na forma que cada banco costuma exportar. */
const OFX_SGML = `OFXHEADER:100
DATA:OFXSGML
CHARSET:1252

<OFX><SIGNONMSGSRSV1><SONRS><FI><ORG>Banco Itau S/A<FID>341</FI></SONRS></SIGNONMSGSRSV1>
<BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKACCTFROM><BANKID>0341<ACCTID>000000</BANKACCTFROM>
<BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261221100000[-03:EST]
<TRNAMT>-146.20
<FITID>20261221001
<MEMO>SUPERMERCADO BOM PRECO
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261215100000[-03:EST]
<TRNAMT>1200,00
<FITID>20261215001
<MEMO>PIX RECEBIDO &amp; CIA
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261215100000
<TRNAMT>3000.00
<MEMO>SALDO TOTAL DISPONIVEL DIA
</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`

describe('OFX', () => {
  it('conta: dia, sentido e descrição; saldo do dia fica de fora', () => {
    expect(read(OFX_SGML)).toMatchObject({ format: 'ofx', kind: 'bank', bank: 'Itaú' })
    expect(short(OFX_SGML)).toEqual([
      ['2026-12-21', -14_620, 'SUPERMERCADO BOM PRECO'],
      ['2026-12-15', 120_000, 'PIX RECEBIDO & CIA'],
    ])
  })

  it('XML numa linha só, com o débito sem sinal', () => {
    const xml =
      '<?xml version="1.0"?><OFX><FI><ORG>NU PAGAMENTOS</ORG><FID>260</FID></FI><BANKTRANLIST>' +
      '<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20261220</DTPOSTED><TRNAMT>12.00</TRNAMT><NAME>Padaria</NAME></STMTTRN>' +
      '<STMTTRN><TRNTYPE>CREDIT</TRNTYPE><DTPOSTED>20261219</DTPOSTED><TRNAMT>8.00</TRNAMT><MEMO>Estorno</MEMO></STMTTRN>' +
      '</BANKTRANLIST></OFX>'
    expect(read(xml).bank).toBe('Nubank')
    expect(short(xml)).toEqual([
      ['2026-12-20', -1200, 'Padaria'],
      ['2026-12-19', 800, 'Estorno'],
    ])
  })

  it('fatura: compra sai, estorno volta, parcela separada do nome', () => {
    const text = `<OFX><CREDITCARDMSGSRSV1><CCSTMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261115<TRNAMT>-100.00<MEMO>LOJA AZUL 02/03
</STMTTRN><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261116<TRNAMT>-30.00<MEMO>Cafe - Parcela 1/2
</STMTTRN><STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261117<TRNAMT>10.00<MEMO>ESTORNO
</STMTTRN></BANKTRANLIST></CCSTMTRS></OFX>`
    expect(read(text).kind).toBe('card')
    expect(orient(read(text), 'card')).toMatchObject([
      { cents: -10_000, description: 'LOJA AZUL', installment: 2, installments: 3 },
      { cents: -3000, description: 'Cafe', installment: 1, installments: 2 },
      { cents: 1000, description: 'ESTORNO', installment: null },
    ])
  })
})

describe('CSV', () => {
  it('fatura com vírgula e compra positiva', () => {
    const text =
      'date,title,amount\n2026-12-10,"Mercado, do Bairro",82.40\n2026-12-09,Uber,19.9\n2026-12-08,Pagamento recebido,-610.40'
    expect(read(text)).toMatchObject({ format: 'csv', kind: 'card' })
    expect(short(text, 'card')).toEqual([
      ['2026-12-10', -8240, 'Mercado, do Bairro'],
      ['2026-12-09', -1990, 'Uber'],
      ['2026-12-08', 61_040, 'Pagamento recebido'],
    ])
  })

  it('conta com identificador: guarda o nome, nunca CPF, agência ou conta', () => {
    const text =
      'Data,Valor,Identificador,Descrição\n' +
      '01/12/2026,-50.00,65a1,Transferência enviada pelo Pix - ANA SILVA - •••.123.456-•• - BANCO X (0001) Agência: 1 Conta: 12345-6\n' +
      '02/12/2026,1200.00,65a2,"Transferência Recebida - BIA & CIA - 12.345.678/0001-90 - BANCO Y Agência: 1 Conta: 99"\n' +
      '03/12/2026,-9.80,65a3,Compra no débito - PADARIA CENTRAL'
    expect(read(text).kind).toBe('bank')
    expect(short(text)).toEqual([
      ['2026-12-01', -5000, 'Pix para ANA SILVA'],
      ['2026-12-02', 120_000, 'Pix de BIA & CIA'],
      ['2026-12-03', -980, 'PADARIA CENTRAL'],
    ])
  })

  it('crédito e débito em colunas separadas, com cabeçalho no meio do arquivo', () => {
    const text = [
      'EXTRATO DE CONTA CORRENTE;;;;;',
      'Agência: 0001;Conta: 000;;;;',
      ';;;;;',
      'Data;Descrição;Docto;Crédito (R$);Débito (R$);Saldo (R$)',
      '01/12/2026;SALDO ANTERIOR;;;;1.000,00',
      '02/12/2026;PIX RECEBIDO;001;1.200,00;;2.200,00',
      '03/12/2026;ENERGIA ELETRICA;002;;-148,30;2.051,70',
      'TOTAL;;;1.200,00;148,30;',
    ].join('\r\n')
    expect(read(text).kind).toBe('bank')
    expect(short(text)).toEqual([
      ['2026-12-02', 120_000, 'PIX RECEBIDO'],
      ['2026-12-03', -14_830, 'ENERGIA ELETRICA'],
    ])
  })

  it('sem cabeçalho: acha as colunas pelo conteúdo', () => {
    const text =
      '21/12/2026;RSHOP-BOM PRECO-21/12;-146,20\n20/12/2026;INT AGUA 0012;-80,00\n19/12/2026;TED RECEBIDA;300,00\n'
    expect(short(text)).toEqual([
      ['2026-12-21', -14_620, 'RSHOP-BOM PRECO-21/12'],
      ['2026-12-20', -8000, 'INT AGUA 0012'],
      ['2026-12-19', 30_000, 'TED RECEBIDA'],
    ])
  })

  it('arquivo que não é extrato explica o que fazer', () => {
    expect(() => read('nome;cidade\nAna;Curitiba')).toThrow(StatementError)
    expect(() => read('')).toThrow(StatementError)
    expect(() => read('Data;Descrição;Valor\n')).toThrow(/Nenhum lançamento/)
  })
})

it('lê UTF-8 e Windows-1252', () => {
  expect(decode(new TextEncoder().encode('Descrição').buffer)).toBe('Descrição')
  expect(decode(new Uint8Array([0x44, 0xe7, 0xe3]).buffer)).toBe('Dçã')
})

it('datas inválidas não viram outro dia', () => {
  expect(toDay('31/02/2026', TODAY)).toBeNull()
  expect(toDay('28/12', TODAY)).toBe('2025-12-28')
  expect(toDay('5/1/27', TODAY)).toBe('2027-01-05')
  expect(toDay('1.234,56', TODAY)).toBeNull()
})

it('o mesmo lugar tem a mesma chave em textos diferentes', () => {
  expect(merchantKey('IFD*PADARIA BOM PAO 0123')).toBe(merchantKey('Padaria Bom Pão'))
  expect(merchantKey('RSHOP-BOM PRECO-21/12')).toBe(merchantKey('Bom Preço'))
  expect(merchantKey('12/12 0001')).toBe('')
  expect(tidy('Compra no débito via NuPay - LOJA X')).toBe('LOJA X')
})
